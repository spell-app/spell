import type { ViewUpdate } from "@codemirror/view"

import { $fetch, UIError, Observable, prop, setDebugGlobal, LoadableFile, MostRecent } from "spell/util"
import { watchServerFiles } from "spell/util/polling"
import { after, type CancelablePromise } from "spell/util/timing"

import { isLiveChannelOpen, joinLiveChannel } from "spell/server/liveClient"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { SPACES } from "spell/app/spaces"
import type { SpellConsole } from "spell/parser/core/console"
import type { LSP } from "spell/app/lsp"
import type { SpellRuntime } from "spell/app/app/runner"
import type { TestRun } from "spell/app/app/runner/spellRuntime"
import type * as UIT from "spell/app/app/ui/ui.types"
import type { EditWay, OldFormsFound, SpellCodeMirror } from "spell/app/app/ui/codemirror"
// NOTE: types only:  the dialogs themselves load on first use, see `dialogs()`.
import type * as Modals from "spell/app/app/solid/modals"
import { navigate } from "spell/app/app/pages/navigation"
import { RunSite, runSite } from "spell/app/app/pages/RunSite"
import { THEME_PAGE, siteEditorUrlFor } from "spell/app/app/pages/pages.types"
import { appTexts } from "spell/app/app/ui/AppTexts"
import { UPGRADE_ON_OPEN_PREF, editorPrefs } from "spell/app/app/editorPrefs"
// Import directly, NOT through the runner barrel, which brings the runners
import { wordsOfLanguages } from "spell/app/app/runner/words"
// By file:  the runner barrel brings the runners themselves
import { loadRuntime } from "spell/app/app/runner/loadRuntime"
import { EditorHistory } from "spell/app/app/EditorHistory"
import { ServerRestarts } from "spell/app/app/ServerRestarts"
import { debugging } from "spell/app/app/Debugging"
import { StartingPoints } from "spell/app/app/StartingPoints"
// By file:  the folder's barrel loads the language service
import { SourceEdits } from "spell/app/lsp/SourceEdits"
// By file:  plain TypeScript, no Solid, as this file must be
import { NotebookPageCells } from "spell/app/app/solid/notebook/NotebookPageCells"
import { declaresSite } from "spell/app/spaces/models/siteFiles"
import { isStaticBuild } from "spell/app/app/static/staticBuild"
import { staticFiles } from "spell/app/app/static/StaticFiles"

////////////////
// ## The editor
////////////////

/**
 * The editor:  what the app shows -- project root, project, file, selection, notices -- and everything it does.
 * - Its state is trackers (`@prop`):
 *   `editor.x = y` anywhere, and Solid code reading `editor.x` re-runs
 *   (through each tracker's own Solid signal:  `spell/app/app/solid/trackersOnSolid`).
 *   A read right after a write sees it.
 * - ONE instance, `editor`, below.
 * - NOTE: methods say `editor.x`, NEVER `this`:  they're handed around unbound, e.g. `setTimeout(editor.compileApp)`.
 * - NOTE: a plain field (`compileAppSoonTimer`, the `last...For...()` helpers) is NOT reactive.
 */
export class EditorStore extends Observable {
  ////////////////
  // ## Project and project actions
  ////////////////

  /**
   * `SPACES.SpellProjectRoot` shown in `SpellEditor`.
   * - Update with `editor.showEditor()`.
   */
  @prop()
  accessor projectRoot: SPACES.SpellProjectRoot | undefined
  /** Get/save last viewed `projectPath` for `projectRootPath`. */
  lastProjectForRoot = lastProjectForRoot

  /**
   * Current `SP.SpellProject` shown in `SpellEditor`.
   * - Update with `editor.showEditor()`.
   */
  @prop()
  accessor project: SP.SpellProject | undefined
  /** Get/save last viewed full `filePath` for `projectPath`. */
  lastFileForProject = lastFileForProject

  /**
   * `SpellFile` etc shown in `SpellEditor`.
   * - Update with `editor.showEditor()`.
   */
  @prop()
  accessor file: EditorFile | undefined
  /** Get/save last `selection` for `filePath`.  */
  lastSelectionForFile = lastSelectionForFile

  /** Show the project / example / guide chooser page. */
  showProjectChooser(): void {
    navigate("/")
  }

  /**
   * The editor's address for Spell UI's site, `spell ui is a site` (`SPACES.SPELL_UI_SITE_PROJECT`):
   * where the home page's footer links to.
   */
  get spellUIUrl(): string {
    return new SP.SpellLocation(SPACES.SPELL_UI_SITE_PROJECT).editorUrl
  }

  /**
   * Show Spell UI's site in the editor, at its home page, as any project opens (`showEditor()`):
   * the Spell menu's Spell UI, and the home page's footer (epic `mockup` T55).
   */
  showSpellUI(): void {
    editor.showEditor(SPACES.SPELL_UI_SITE_PROJECT)
  }

  /** Show the theme editor's page (`<ThemeEditorPage>`). */
  showThemeEditor(): void {
    navigate(THEME_PAGE)
  }

  /** Open the theme editor's page in a new window, this one staying as it is (the project menu's Theme ›). */
  openThemeEditor(): void {
    window.open(new URL(THEME_PAGE, location.href).href, "_blank", "noopener")
  }

  /**
   * Show the site editor (`<SiteEditorPage>`, epic `mockup` P4) for the project at `projectPath`, default the current
   * one:  its pages, as a tree and a board.
   */
  showSiteEditor(projectPath = editor.project?.path): void {
    if (projectPath) navigate(siteEditorUrlFor(projectPath))
  }

  /**
   * The site whose editor opened a page in Edit:  its project's path, for the editor's "Back to the site" link
   * (`<BackToSite>`);  none once another project is shown.
   */
  @prop({ type: "text" })
  accessor cameFromSite: string | undefined

  /**
   * Show `<SpellEditor>` for `path` (default:  current file), and compile.
   * - Updates the URL, whose route calls `selectPath()`.
   * - In Design, it stays in Design (`isDesigning`):  another file's tab opens that file there.
   *   `page` says which, when it matters:  the top bar's Edit and Design tabs.
   */
  showEditor(path?: string, selection?: UIT.EditorSelection, page: EditingPage = "same"): void {
    // pressing Edit on a page of the running site opens that page's file
    if (!path && editor.projectPage === "runner") path = editor.pageShownInSite()?.path
    if (!path) path = editor.file?.path
    // TODO: selection!!!!
    try {
      navigate(editor.editingUrlFor(new SP.SpellLocation(path!), page))
      void editor.compileApp()
    } catch {
      editor.showError(appTexts.text("pathInvalid", { path: String(path) }))
    }
  }

  /**
   * Show `<SpellEditor>` in Run for `path` (default:  current file), and compile.
   * - Updates the URL, whose route calls `selectPath()`.
   */
  async showRunner(path?: string): Promise<void> {
    if (!path) path = editor.file?.path
    try {
      navigate(editor.siteRunUrlFor(path!) ?? new SP.SpellLocation(path!).runnerUrl)
      // what's running is this program as it is now:  a game in progress goes on
      if (!editor.isRunningLatest) void editor.compileApp()
    } catch {
      editor.showError(appTexts.text("pathInvalid", { path: String(path) }))
    }
  }

  /**
   * Show the current `project`'s settings, in a dialog (`<ProjectSettings>`).
   * - Through a DYNAMIC `import()`:  `editor.ts` stays free of Solid and `spell-ui`.
   * - NEVER throws:  an error loading the dialog, or saving, shows as the editor's error.
   */
  showProjectSettings(): void {
    const { project, projectRoot } = editor
    if (!project || !projectRoot) return
    void import("spell/app/app/pages/ProjectSettings")
      .then(({ openProjectSettings }) => openProjectSettings(project, projectRoot, (error) => editor.showError(error)))
      .catch((error) => editor.showError(error))
  }

  // TODO: these are referenced by `spell/app/app/solid`'s `Actions` but not yet implemented.
  /** Show help. TODO: not yet implemented. */
  showHelp(): void {
    console.warn("TODO: editor.showHelp() not yet implemented")
  }
  /**
   * Show the Keyboard Shortcuts dialog (`openShortcuts()`, epic `editor` P36):  every key of the editor's one list,
   * grouped by where it works, with a search field.
   * - Help › Keyboard Shortcuts, and ? outside the code and the fields.
   * - NEVER throws:  an error loading the dialog shows as the editor's error.
   */
  showShortcuts(): void {
    void dialogs()
      .then((modals) => modals.openShortcuts())
      .catch((error: unknown) => editor.showError(error))
  }
  /**
   * Show the Servers dialog (`openServers()`, epic `editor` T185):  the server keeper's Spell Servers page at `page`,
   * framed;  Help › Servers, which knows the page's address (`ServersGlance.page`).
   * - NEVER throws:  an error loading the dialog shows as the editor's error.
   */
  showServers(page: string): void {
    void dialogs()
      .then((modals) => modals.openServers({ page }))
      .catch((error: unknown) => editor.showError(error))
  }
  /**
   * Show the "You" panel (`openYouPanel()`, epic `people-and-orgs` P9):
   * this machine's person to change, and their orgs.
   * - Save writes their `__me.json5`.
   * - An error reading or saving them shows as the editor's error.
   */
  async showYou(): Promise<void> {
    try {
      await (await dialogs()).openYouPanel()
    } catch (error) {
      editor.showError(error)
    }
  }

  /**
   * Last project page shown:  `"editor"`, `"runner"` or `"site"`.
   * - Set by the page's route:  `runner` for `/run/`, `site` for the site editor's `/site/` (epic `mockup` P4).
   */
  @prop({ type: "text", default: "editor" })
  accessor projectPage!: "editor" | "runner" | "site"

  /**
   * Is the editor page in Design (`/design/...`, epic `editor` P37), not Edit?
   * - Set by the page's route, with `projectPage` (`"editor"` for both).
   * - The app pane shows `<DesignStage>`:  the bit of a view picked to design, not the whole app.
   */
  @prop({ type: "choice", default: false })
  accessor isDesigning!: boolean

  /**
   * The editor page's address for `location`, in Edit or Design:
   * `"same"`, the one showing (`isDesigning`);  `"edit"` or `"design"`, that one.
   */
  editingUrlFor(location: SP.SpellLocation, page: EditingPage = "same"): string {
    const isDesign = page === "same" ? editor.isDesigning && editor.projectPage === "editor" : page === "design"
    return isDesign ? location.designUrl : location.editorUrl
  }

  /**
   * Select a `path` to show in `<SpellEditor>`, in Edit or Run.
   * - Pass `selection` (its `anchor` and `head`) to set the cursor in the file.
   */
  async selectPath(path: string, selection?: UIT.EditorSelection): Promise<void> {
    let location: SP.SpellLocation
    try {
      location = new SP.SpellLocation(path)
    } catch {
      console.warn(`editor.selectPath('${path}'): invalid path`)
      // default to user projects if `new SP.SpellLocation()` throws
      location = new SP.SpellLocation(SPACES.localPerson.address)
    }
    console.info("editor.selectPath", { path, location })

    const projectRoot = new SPACES.SpellProjectRoot(location.projectRoot)
    const sameRoot = editor.projectRoot === projectRoot
    if (!sameRoot) {
      console.info("selecting projectRoot", projectRoot)
      await projectRoot.load(undefined)
      editor.projectRoot = projectRoot
    }
    const projectPaths = projectRoot.projectPaths

    // Figure out which project to show, using pref if not specified in `path`
    let projectPath =
      location.isProjectPath || location.isFilePath //
        ? location.projectPath
        : editor.lastProjectForRoot(location.projectRoot)
    if (!projectPath || !projectPaths.includes(projectPath)) projectPath = projectPaths[0]
    // TODO: what if no project???
    const project = new SP.SpellProject(projectPath)
    // DEBUG: access globally as `window.project`
    window.project = project
    const sameProject = editor.project === project
    if (!sameProject) {
      console.info("selecting project", project)
      // the old app goes at once, never shown while this one loads (I254);  nor run again meanwhile, or drawn back
      comingProject = project
      appRuntime?.unmountApp()
      // what its compiles as typing paused built, saved as it's left:  another project may import it
      editor.project?.saveUnsavedOutput().catch((error: unknown) => console.error("couldn't save built files", error))
      // the one shown goes, if it was a start card's and not kept (epic `mockup` I42):  asked while this one loads
      void editor.leaveProject()
      editor.history.clear()
      if (editor.cameFromSite !== project.path) editor.cameFromSite = undefined
      // stop current compilation
      editor.clearCompileAppSoon()
      // remember this project was selected for projectRoot
      editor.lastProjectForRoot(location.projectRoot, projectPath)
      // the loading screen says each step, until it runs (`opening`)
      editor.noteOpening(project, "opening")
      try {
        await project.load(undefined)
      } catch (error) {
        editor.openingDone(project)
        throw error
      }
      // another project was picked while this one loaded:  that one shows, not this
      if (comingProject !== project) return
      editor.noteOpening(project, "reading")
    }

    // Figure out which file to show, using pref if not specified in `path`
    let filePath = location.isFilePath //
      ? location.filePath
      : editor.lastFileForProject(project.path)
    if (!filePath || !project.getFile(filePath)) {
      filePath = project.activeImports[0]?.path || project.files[0]?.path || ""
    }
    // TODO: what if no file???

    const file: EditorFile | undefined = project.getFile(filePath)
    if (!file) {
      editor.openingDone(project)
      throw new Error(`editor.selectPath('${path}'): no file found for '${filePath}'.`)
    }
    // if we landed on something else other than the original path, navigate to it --
    // but not in Run of a site:  its URL names the page shown, the project's alone for its `/` (`RunSite`, epic
    // `mockup` P2);  the site editor's URL names the project, whichever file is shown (epic `mockup` P4)
    const showsSitePage =
      (editor.projectPage === "runner" &&
        (runSite.address() !== "/" || (sameProject && editor.isRunningSite) || editor.projectHasSite(project))) ||
      editor.projectPage === "site"
    if (path !== file.path && !showsSitePage) {
      // console.warn({ path, file: file.path })
      const url = editor.projectPage === "editor" ? editor.editingUrlFor(file.location) : file.location.runnerUrl
      // keep the address's query and hash, which name no file:  a program's own (`?server=met`, its tab)
      const { search, hash } = globalThis.location ?? { search: "", hash: "" }
      navigate(`${url}${search}${hash}`, { replace: true })
      return
    }

    const sameFile = editor.file === file
    if (!sameFile) {
      console.info("selecting file", file)
      editor.lastFileForProject(project.path, file.path)
      // restore file selection -- we'll use this below as a flag to reselect
      file.initialSelection = editor.lastSelectionForFile(file.path)
    }
    // if we were passed a `selection` and path matches full path passed in, select it
    if (selection && path === file.path) file.initialSelection = selection

    // Set project and file together:
    // `<FileTabs>` reads both, and would list the old project's file among the new one's
    editor.project = project
    editor.file = file
    // the projects shown before the last few drop their parse, keeping their text (epic `solid-2-final` P10)
    keptWhole.use(project)
    await file.load(undefined)
    const pageCameIntoPlay = editor.bringIntoPlay(project, file)
    startingPoints.note(project.path, project.files)
    if (!sameProject) void editor.refreshDrafts()
    // If we switched projects, recompile
    if (!sameProject || pageCameIntoPlay) void editor.compileApp()
  }

  /**
   * In Edit, the open file's page, when it's alone in its file, is what's compiled (`project.pagesInPlay`).
   * - Answers whether it wasn't before.
   * - A project with no page alone in a file compiles as it always has:  `pagesInPlay` costs it nothing.
   * - In Run, what the site shows comes in as it's shown:  `pageNeeded()`.
   */
  bringIntoPlay(project: SP.SpellProject, file: EditorFile): boolean {
    project.pagesInPlay ??= new Set()
    if (editor.projectPage !== "editor" || !(file instanceof SP.SpellFile)) return false
    if (project.pagesInPlay.has(file.path) || !project.headFor(file)) return false
    project.pagesInPlay.add(file.path)
    return true
  }

  /**
   * A running site is about to show page class `className`:  compile it in, if it isn't yet
   * (`SP.SpellProject.pagesInPlay`), then let the site show it.
   * - A page open in Edit is what shows, so the site doesn't:  `false`.
   * - Waits for the run in progress to finish:  the page is added to it (`LiveEdit`, a type added).
   * - NEVER throws:  a page that won't compile shows its errors in the console, and the site's error page.
   */
  pageNeeded(className: string): Promise<boolean> | boolean | undefined {
    const { project, file } = editor
    if (!project?.pagesInPlay) return undefined
    if (editor.projectPage === "editor" && file instanceof SP.SpellFile && project.headFor(file)) return false
    const page = project.fileForPage(className)
    if (!page || project.pagesInPlay.has(page.path)) return undefined
    project.pagesInPlay.add(page.path)
    const running = editor.appRun
    return (async () => {
      await running.catch(() => undefined)
      await editor.compileApp().catch(editor.showError)
      return true
    })()
  }

  /** The program running now, starting:  a page compiled in waits for it (`pageNeeded()`).  NOTE: not reactive. */
  appRun: Promise<unknown> = Promise.resolve()

  /**
   * Show `match` in its file, with the cursor on it.
   * - May be off if the text has changed since it matched.
   */
  async showMatch(match: P.Match): Promise<void> {
    const path = match.getScopeOfType(P.FileScope)?.path
    if (!path) return
    const selection: UIT.EditorSelection = {
      anchor: { line: match.line ?? 0, ch: match.char ?? 0, offset: match.start },
      head: { line: match.line ?? 0, ch: (match.char ?? 0) + match.inputText.length, offset: match.end },
      // TODO: scroll!!!?!?!?!
      scroll: { event: "cursor", percent: 0, max: 0, current: 0, total: 0, visible: 0 }
    }
    // TODO: showEditor...
    await editor.selectPath(path, selection)
    // TODO....???
    editor.onInputEffect()
  }

  /**
   * Create an app in `projectRoot` (default:  the current one), and show it.
   * - No `projectId`:  asks the user for one.
   */
  async createApp(projectRoot?: SPACES.SpellProjectRoot, projectId?: string): Promise<void> {
    // NOTE: defaulted here, NOT in the signature:
    // a default referencing `editor` would make `typeof EDITOR_DEFAULTS` circular,
    // since defaults are part of the member's type.
    projectRoot ??= editor.rootForNew
    try {
      projectId ??= await editor.askForProjectId(
        projectRoot,
        appTexts.text("askNewAppName", appTexts.groupWords(projectRoot))
      )
      if (!projectId) return
      const project = await projectRoot.createApp(projectId)
      editor.showEditor(project.path)
      editor.showKept(appTexts.text("createdApp", { ...appTexts.groupWords(projectRoot), name: project.title }))
    } catch (e) {
      editor.showError(e)
    }
  }

  /**
   * Ask for a project's name in Spell's dialog, and answer its new id;  `undefined` if cancelled or empty.
   * - `basedOn`:  the project it's made from, whose name it starts with, and whose group it goes in.
   */
  async askForProjectId(
    projectRoot: SPACES.SpellProjectRoot,
    message: string,
    basedOn?: SP.SpellProject
  ): Promise<string | undefined> {
    const name = await editor.prompt({ message, defaultValue: basedOn?.projectName ?? NEW_PROJECT_NAME })
    return name ? projectRoot.projectIdForName(name, basedOn?.projectId) : undefined
  }

  /**
   * Duplicate a project under `newProjectId` (no id:  asks for its name).
   * - `project`:  which one, e.g. a home page card's (epic `mockup` T47);  none:  the open one.
   * - The open one's copy is shown;  another's stays where it is, its copy a card beside it.
   */
  async duplicateApp({
    project: _project,
    newProjectId
  }: ProjectAction & { newProjectId?: string } = {}): Promise<void> {
    try {
      const { project, projectRoot, isOpen } = editor.actionOn(_project)
      const canChange = editor.canChangeIn(projectRoot)
      if (canChange) {
        newProjectId ??= await editor.askForProjectId(
          projectRoot,
          appTexts.text("askNewAppName", appTexts.groupWords(projectRoot)),
          project
        )
        if (!newProjectId) return
      }
      // the static build:  a copy of a built-in project is the visitor's own
      const newProject = canChange
        ? await projectRoot.duplicateApp(project.projectId, newProjectId!)
        : await editor.rootForNew.copyHere(project.projectId)
      if (newProject) {
        if (isOpen) editor.showEditor(newProject.path)
        editor.showKept(appTexts.text("duplicatedApp", appTexts.groupWords(projectRoot)))
      }
    } catch (e) {
      editor.showError(e)
    }
  }
  /**
   * Rename a project to `newProjectId` (no id:  asks for its name).
   * - `project`:  which one, e.g. a home page card's (epic `mockup` T47);  none:  the open one, shown under its new name.
   */
  async renameApp({ project: _project, newProjectId }: ProjectAction & { newProjectId?: string } = {}): Promise<void> {
    try {
      const { project, projectRoot, isOpen } = editor.actionOn(_project)
      newProjectId ??= await editor.askForProjectId(
        projectRoot,
        appTexts.text("askRenameApp", appTexts.groupWords(projectRoot)),
        project
      )
      if (!newProjectId) return
      const renamed = await projectRoot.renameApp(project.projectId, newProjectId)
      if (renamed) {
        if (isOpen) editor.showEditor(renamed.path)
        editor.showNotice(appTexts.text("renamedApp", appTexts.groupWords(projectRoot)))
      }
    } catch (e) {
      editor.showError(e)
    }
  }
  /**
   * Delete a project (after asking).
   * - `project`:  which one, e.g. a home page card's (epic `mockup` T47);
   *   none:  the open one, then shows its group, which selects another project.
   */
  async deleteApp({ project: _project }: ProjectAction = {}): Promise<void> {
    try {
      const { project, projectRoot, isOpen } = editor.actionOn(_project)
      const message = appTexts.text("confirmRemoveApp", {
        ...appTexts.groupWords(projectRoot),
        name: project.projectName!
      })
      if (!(await editor.confirm({ message }))) return
      const removed = await projectRoot.deleteApp(project.projectId)
      if (removed) {
        // Navigate to the projectRoot, which will select another project
        if (isOpen) editor.showEditor(projectRoot.path)
        editor.showNotice(appTexts.text("removedApp", appTexts.groupWords(projectRoot)))
      }
    } catch (e) {
      editor.showError(e)
    }
  }

  /**
   * A project running alone, the runner, in a new browser tab (the home page's card menu, epic `mockup` T47).
   * - `project`:  which one;  none:  the open one.
   */
  runInNewTab({ project: _project }: ProjectAction = {}): void {
    const { project } = editor.actionOn(_project)
    window.open(new SP.SpellLocation(project.path).runnerUrl, "_blank", "noopener")
  }

  /**
   * Preview:  the open project's app alone, in a new browser tab, with nothing of Spell round it (epic `editor` I327,
   * T172;  Run › Preview, ⌥⌘Enter):  Preview's own address, `/preview/<project>/<site address>` (`previewUrlFor()`,
   * epic `spell-main` P3), so a reload, a copy of it or another tab is Preview still.
   * - At the page the app shows now, so its routing is tried from there:  in Run, the editor's own address;  in Edit or
   *   Design, the address Run would show (`showRunner()`), a site's page shown now, else the project's.
   * - The editor's tab stays as it is.
   * - Call from a key or a click:  a browser opens a tab only for one.
   */
  preview(): void {
    const { file } = editor
    if (!file) return
    const { pathname, search, hash } = globalThis.location
    const url =
      editor.projectPage === "runner"
        ? `${pathname}${search}${hash}`
        : (editor.siteRunUrlFor(file.path) ?? file.location.runnerUrl)
    window.open(previewUrlFor(url), "_blank", "noopener")
  }

  /**
   * Update a project's card picture, its `__thumbnail.png`, from its app as the person sets it up
   * (`<AppSnapshot>`, epic `mockup` T47):  the app running in a phone's screen, a snapshot of it, cropped to the card.
   * - `project`:  which one, e.g. a home page card's;  none:  the open one.
   * - Cancelled at any step:  nothing is saved.
   * - Its card shows the new picture at once:  the group's list is read again.
   * - Not in the static build:  it keeps no pictures.
   * - Answers whether it saved one.
   * - NEVER throws:  a failure is shown.
   */
  async updateSnapshot({ project: _project }: ProjectAction = {}): Promise<boolean> {
    if (isStaticBuild) return false
    try {
      const { project, projectRoot } = editor.actionOn(_project)
      const { openAppSnapshot } = await dialogs()
      const picture = await openAppSnapshot({
        // Preview's page, the app alone:  never the editor in a phone's screen
        runnerUrl: previewUrlFor(new SP.SpellLocation(project.path).runnerUrl),
        title: project.title
      })
      if (!picture) return false
      await new SPACES.ProjectFiles(project).writeFile(SPACES.PROJECT_THUMBNAIL, picture)
      await projectRoot.reload()
      editor.showNotice(appTexts.text("snapshotSaved"))
      return true
    } catch (e) {
      editor.showError(e)
      return false
    }
  }

  /**
   * The project a project action is about, and its group:
   * - `project` given:  that one, e.g. a home page card's (epic `mockup` T47), its group worked out from its address
   * - else the open one
   * - `isOpen`:  it's the project the editor has open, so the action may show where it went
   * - throws if there's neither
   */
  actionOn(project: SP.SpellProject | undefined): {
    project: SP.SpellProject
    projectRoot: SPACES.SpellProjectRoot
    isOpen: boolean
  } {
    const open = editor.project
    if (!project || project === open) {
      if (!open || !editor.projectRoot) throw new TypeError("editor.actionOn():  no project open;  pass `project`")
      return { project: open, projectRoot: editor.projectRoot, isOpen: true }
    }
    const projectRoot = new SPACES.SpellProjectRoot(new SP.SpellLocation(project.path).projectRoot!)
    return { project, projectRoot, isOpen: false }
  }

  /**
   * Compile current `project` and, if compilation produced output, execute it.
   * - `way`:  `"on purpose"` (the default:  Cmd-Enter, Restart, a menu) or `"as typing pauses"` (`compileAppSoon()`)
   *   - on purpose:  the built files are saved, and the compiled program printed in the program's console
   *   - as typing pauses:  neither (epic `solid-2-final` P9);  the program runs from what's in memory,
   *     and Save writes the built files (`saveAll()`, `SpellProject.saveUnsavedOutput()`)
   * - SIDE EFFECT: clears `runtimeConsole()` and cancels any pending `compileAppSoon()` timer first.
   */
  async compileApp(way: CompileWay = "on purpose"): Promise<void> {
    const { project, file } = editor
    if (!project || !file) return
    const onPurpose = way !== "as typing pauses"

    const output = (await editor.loadRuntime()).core.console
    output.clear()
    try {
      output.group(appTexts.text("consoleCompiling"), project)

      editor.clearCompileAppSoon()
      const save = onPurpose ? true : "later"
      // off the page's thread, where the language worker has every edit (epic `solid-2-final` P18);  what it wrote is
      // kept in the compile cache for a reload, under the key of the text it compiled:  only when nothing was typed
      // while it compiled, so the key before and after agree (I57)
      if (editor.opening?.projectId === project.projectId) editor.noteOpening(project, "checking")
      const keyBefore = editor.compileElsewhere ? await project.compileCacheKey() : undefined
      // the compile cache asked first, as the page's own compile asks it (epic `spell-main` I17):  a reload of a project
      // that hasn't changed since compiles nothing.  Not as typing pauses:  that text was just typed, so never kept.
      const fromCache = !!keyBefore && onPurpose && (await project.takeFromCache(keyBefore, { save }))
      if (!fromCache) {
        const elsewhere = await editor.compileElsewhere?.(project)
        const cacheKey =
          elsewhere && keyBefore && (await project.compileCacheKey()) === keyBefore ? keyBefore : undefined
        if (elsewhere) await project.takeCompiled(elsewhere, { save, cacheKey })
        else await project.compile(undefined, { save })
      }
      // its built text changed:  a program that imports it reads it again (`fetchCompiled()`)
      forgetCompiled(project.projectId)
      // every file's loaded now, whichever was shown first
      startingPoints.note(project.path, project.files)
      editor.edits++
      // from the compile cache, nothing's parsed or compiled:  the side bar, the Types tab, the code's marks and the
      // compiled-code pane compile it now, behind the running app (epic `language` P27, r11)
      if (project.compiledFrom === "cache") void editor.compileBehind(project)
      // the Types tab:  its tree follows the code, compiled or not
      else await editor.refreshScopes()
      // written for an older Spell:  upgraded, or the notice offering it (epic `language` P68)
      void editor.offerUpgrade(project).catch((error) => editor.showError(error))
      const { compiled } = project

      if (compiled) {
        // the compiled-code pane shows it already:  printed whole only when asked for on purpose
        if (onPurpose) {
          output.groupCollapsed(appTexts.text("consoleCompiledTo"))
          const lines = compiled
            .replace(/\t/g, "   ")
            .split("\n")
            .map((line, lineNum) => `${lineNum}`.padStart(4, " ") + `  ${line}`)
            .join("\n")
          output.log(lines)
          output.groupEnd()
        }

        if (editor.opening?.projectId === project.projectId) editor.noteOpening(project, "starting")
        await editor.executeCompiledApp()
      }
    } finally {
      output.groupEnd()
      // running, or nothing to run:  the loading screen can go (`opening`)
      editor.openingDone(project)
    }
  }

  /**
   * Compile current `project` and run it afresh, on purpose:  the Restart button, a new deal (Q25).
   * - Every other compile keeps the program's things, e.g. the game in progress -- see `executeCompiledApp()`.
   */
  async restartApp(): Promise<void> {
    editor.startAfresh = true
    await editor.compileApp()
  }

  /**
   * "Reset to Saved":  drop every change to current `project` not saved, after asking.
   * - On a server:  each file with unsaved changes read from the server again, then a recompile.
   * - The static build (no server, nothing saved):  forget the visitor's edits, and show the project as the build has
   *   it (`StaticFiles.reset()`).
   *   SIDE EFFECT:  reloads the page, so every file, model and run starts from the build's copy.
   */
  async resetApp(): Promise<void> {
    const { project, projectRoot } = editor
    if (!project) return
    const message = appTexts.text("resetAppConfirm", appTexts.groupWords(projectRoot))
    if (!(await editor.confirm({ message }))) return
    if (isStaticBuild) {
      await staticFiles.reset(project.projectId)
      location.reload()
      return
    }
    editor.clearCompileAppSoon()
    try {
      const unsaved = project.imports.filter(({ file }) => file.isDirty)
      await Promise.all(unsaved.map(({ file }) => editor.readAgain(file)))
      void editor.compileApp()
    } catch (error) {
      editor.showError(error)
    }
  }

  /**
   * Keep `file`'s edit while AutoSave is on (`isAutoSaving`):  on unless a person turned it off (Owen, epic `mockup`).
   * - Once typing pauses for `KEEP_DELAY_MS`, so a server isn't sent every key;  the static build keeps it at once.
   * - Leaving the page keeps what's waiting (`keepWaitingEdits()`).
   * - Saved through `LoadableFile.fetch`:  in the static build, that keeps it in the browser (`StaticFiles`).
   * - Off:  it waits for Save.
   * - A locked page's file is never kept (`isLocked()`).
   * - NEVER throws:  a failure is logged.
   */
  keepEdit(file: SP.AnySpellFile): void {
    if (!editor.isAutoSaving || editor.isLocked(file)) return
    clearTimeout(waitingKeeps.get(file))
    if (isStaticBuild) return editor.keepNow(file)
    waitingKeeps.set(
      file,
      setTimeout(() => editor.keepNow(file), KEEP_DELAY_MS)
    )
  }

  /**
   * Keep every edit still waiting for typing to pause (`keepEdit()`), e.g. as the page goes.  NEVER throws.
   * - And what the compiles as typing paused built (`compileApp()`), best effort.
   */
  keepWaitingEdits(): void {
    for (const [file, waiting] of waitingKeeps) {
      clearTimeout(waiting)
      editor.keepNow(file)
    }
    if (!isStaticBuild) {
      editor.project?.saveUnsavedOutput().catch((error: unknown) => console.error("couldn't save built files", error))
    }
  }

  /** Drop `file`'s edit still waiting for typing to pause (`keepEdit()`):  Save or a revert deals with it now. */
  private forgetWaitingKeep(file: SP.AnySpellFile): void {
    clearTimeout(waitingKeeps.get(file))
    waitingKeeps.delete(file)
  }

  /**
   * Keep `file` now, if it still has changes.  NEVER throws:  a failure is logged.
   * - Failed as Spell restarts (`ServerRestarts.wentDown()`):  kept again once it's back (T177).
   */
  private keepNow(file: SP.AnySpellFile): void {
    waitingKeeps.delete(file)
    if (!file.isDirty) return
    // the text typed, from the code editor holding it (`SpellProject.textLater()`)
    file.project.takeWaitingText()
    void file
      .save(undefined)
      ?.then(() => editor.refreshDrafts())
      .catch((error) => {
        // Spell restarting (every merge into main):  kept once it's back, never lost quietly (epic `editor` T177)
        void ServerRestarts.wentDown().then((isDown) => {
          if (isDown) return ServerRestarts.whenBack().then(() => editor.keepNow(file))
          console.error(`couldn't keep the edit to ${file.path}:`, error)
        })
      })
  }

  /**
   * Is each edit kept as it's made?  File › AutoSave;  remembered.
   * - On until a person turns it off.
   */
  @prop({ type: "choice", init: () => editorPrefs.get(AUTO_SAVE_PREF) === true })
  accessor isAutoSaving!: boolean

  /** Turn AutoSave on or off, and remember which. */
  toggleAutoSave(): void {
    editor.isAutoSaving = !editor.isAutoSaving
    editorPrefs.set(AUTO_SAVE_PREF, editor.isAutoSaving)
  }

  /** Does the next run start afresh?  Set by `restartApp()`, and cleared as the run starts. */
  startAfresh = false

  /**
   * How far the editor's got opening a project, until it runs:  the loading screen says it (`stepsOnLoadingScreen()`,
   * epic `editor` P45, T176);  `undefined`:  nothing's being opened.
   * - Set by `selectPath()` as a project is picked, then by its first `compileApp()`, which clears it once the
   *   program has started (or has nothing to run).
   * - Every project picked has one, but only the first is seen:  the loading screen has gone by the second.
   */
  @prop()
  accessor opening: OpeningStep | undefined

  /** Say how far opening `project` has got:  `opening`'s next step. */
  noteOpening(project: SP.SpellProject, step: OpeningStepName): void {
    editor.opening = { step, projectId: project.projectId, projectName: project.projectName ?? project.projectId }
  }

  /** Opening `project` is done (or failed):  `opening` goes, unless it's another project's by now. */
  openingDone(project: SP.SpellProject): void {
    if (editor.opening?.projectId === project.projectId) editor.opening = undefined
  }

  /**
   * Does the project being opened, or the one open, wait on a build of `projectId`:  it, or one it imports,
   * through other projects too?
   * - The loading screen counts only these builds:  another tab opening another project builds others.
   * - A project not loaded yet imports nothing:  its imports are read from its project file, once loaded.
   */
  waitsOnBuildOf(projectId: string): boolean {
    const opened = editor.opening?.projectId ?? editor.project?.projectId
    if (!opened) return false
    const seen = new Set<string>()
    const next = [opened]
    while (next.length) {
      const id = next.pop()!
      if (id === projectId) return true
      if (seen.has(id)) continue
      seen.add(id)
      next.push(...new SP.SpellProject(id).projectImports.map((it) => it.projectId))
    }
    return false
  }

  /**
   * Why the program's last edit needs a restart to show, for the console's sake:  `undefined`:  no edit's waiting.
   * - The running app stays as it is meanwhile:  never a surprise reload (epic `editor`, Edit Without Redraw).
   * - `<RestartNeeded>` shows it, with a Restart button.
   * - Set through `noteRestartNeeded()`, which shows the message again after a close.
   */
  @prop()
  accessor restartNeededBecause: string | undefined

  /**
   * Did the person close `<RestartNeeded>`'s message?
   * It stays closed until the next edit that needs a restart (`noteRestartNeeded()`).
   * - `restartNeededBecause` stays set meanwhile:  a run that can't take an edit still starts afresh (`RunSite`).
   */
  @prop()
  accessor isRestartNoticeDismissed: boolean | undefined

  /**
   * The program's run says whether its last edit needs a restart:  `reason`, or `undefined` when it took it.
   * - SIDE EFFECT:  a new reason shows `<RestartNeeded>` again, even after a close.
   */
  noteRestartNeeded(reason: string | undefined): void {
    editor.restartNeededBecause = reason
    if (reason) editor.isRestartNoticeDismissed = false
  }

  /** Close `<RestartNeeded>`'s message till the next edit that needs a restart. */
  dismissRestartNeeded(): void {
    editor.isRestartNoticeDismissed = true
  }

  /**
   * How many times a program has finished running on the page (reactive):  what's read off its things afresh then
   * re-runs, e.g. the editor's own Spell's zones (`<EditorZones>`, T63), as a run afresh makes its things anew.
   */
  @prop({ type: "number", default: 0 })
  accessor programRuns!: number

  /** Path of the project run last:  a compile of the same project keeps its things. */
  lastExecutedPath: string | undefined = undefined

  /** Does `project` hold a site?  Its Run shows the site, and Edit its own pages (epic `notebook` P10). */
  projectHasSite(project: SP.SpellProject): boolean {
    return project.spellFiles.some((file) => file.contents && declaresSite(file.contents))
  }

  /**
   * Is `project` one of the editor's own (`@spell/editor/spell-editor`, epic `editor` P22)?
   * - Its app pane shows each of its views in a zone (`<EditorZones>`, T63), not its app:  it runs as a layout.
   */
  isEditorPiece(project: SP.SpellProject | undefined): boolean {
    return !!project && SPACES.isEditorPieceProject(project.path)
  }

  /** Is `project` a site of pages alone in their files, e.g. the Spell UI site?  It wears the docs look in Run. */
  isNotebookSite(project: SP.SpellProject): boolean {
    return (
      editor.projectPage === "runner" && project.isLoaded && editor.projectHasSite(project) && project.hasAlonePages
    )
  }

  /** The running program's site, if any. */
  private get runningSite(): RunningSite | undefined {
    return (appRuntime as unknown as { core: { RUNTIME?: { site?: RunningSite } } } | undefined)?.core.RUNTIME?.site
  }

  /** The file of the page the running site is showing:  `editor.pageFileAt()`. */
  pageShownInSite(): SP.AnySpellFile | undefined {
    return editor.project && editor.pageFileAt(editor.project, runSite.address())
  }

  /**
   * The file of `project` holding the running site's page at `address`, for Run's Edit and the notebook:
   * - by its class, else by its name in the site file (`Systems is a page`, class `System`;  epic `mockup` I16)
   * - the same lookup as Run's URL (`RunSite.fileHolding()`);  none for a page declared in the site file
   */
  pageFileAt(project: SP.SpellProject, address: string): SP.AnySpellFile | undefined {
    const entry = editor.runningSite?.pageFor(address)?.entry
    return entry && RunSite.fileHolding(entry, project)
  }

  /**
   * Run's URL showing file `path` in the running site (`RunSite.urlFor()`):  a page's address, never the file's
   * - the address of the page it holds, when the site routes one:  `/run/owen@spell/dashboard/hardware/systems`
   * - else the page the site shows now, e.g. for the site file:  Run shows the site, never a file of it
   * - `undefined` when it's not the current file, or no site of the project runs
   */
  siteRunUrlFor(path: string): string | undefined {
    const { project, file } = editor
    if (!project || !editor.isRunningSite || file?.path !== path) return undefined
    return runSite.urlFor(runSite.addressOfFile(path) ?? runSite.address())
  }

  /** Does the current `project`'s site run, so its pages have addresses? */
  get isRunningSite(): boolean {
    return !!editor.runningSite && !!editor.project && editor.lastExecutedPath === editor.project.path
  }

  /** The running site's pages, in its order:  none when no site of the current `project` runs. */
  sitePages(): RunningSitePage[] {
    return editor.isRunningSite ? (editor.runningSite?.allPages() ?? []) : []
  }

  /** The running site's page at `address`:  `undefined` for none, or when no site of the current `project` runs. */
  sitePageAt(address: string): RunningSitePage | undefined {
    return editor.isRunningSite ? editor.runningSite?.pageFor(address)?.entry : undefined
  }

  /** The compiled program run last:  `isRunningLatest` compares it. */
  lastExecutedProgram: string | undefined = undefined

  /** Is the running app the project as it is now, so there's nothing to run again? */
  get isRunningLatest(): boolean {
    const { project } = editor
    const compiled = project?.outputFile.contents ?? project?.compiled
    return (
      !!compiled &&
      !project?.isDirty &&
      editor.lastExecutedPath === project?.path &&
      editor.lastExecutedProgram === compiled
    )
  }

  /**
   * Run current `project`, already `compiled`, on the runtime programs run on.
   * - Logs how it went to `runtimeConsole()`.  See `runCompiled()`.
   * - The project run last, compiled again:  its things carry over, e.g. the game in progress
   *   (epic `drawable-thing` P16), unless:
   *   - `restartApp()` asked for a fresh start
   *   - or the edit changed the program's start (`runCompiled()`, P17)
   * - Runs what it wrote to `<Project>.spell.js`:  its declarations are in `<Project>.declarations.json5`.
   * - Its remembered props come back from its last run, kept under its project id (`runCompiled()`).
   * - Each project it imports is fetched afresh, so a recompiled library shows at once.
   * - An error's stack goes to devtools too -- `runCompiled()` logs it.
   */
  async executeCompiledApp(): Promise<void> {
    const { project } = editor
    const compiled = project?.outputFile.contents ?? project?.compiled
    if (!project || !compiled) return
    // the site editor shows no app:  run, it'd draw over the page (epic `mockup` P4)
    if (editor.projectPage === "site") return
    // no page shows an app (Home), or this project is leaving for another:  it'd draw over what's there (I254)
    if (!isShowingApp(project)) return
    const runtime = await editor.loadRuntime()
    if (!isShowingApp(project)) return
    const output = runtime.core.console
    const words = appTexts.groupWords(editor.projectRoot)
    output.group(appTexts.text("consoleExecuting", words))
    // the editor's own Spell starts afresh each time:  its zones draw its views anew, from the edit (T63)
    const keepThings = !editor.startAfresh && editor.lastExecutedPath === project.path && !editor.isEditorPiece(project)
    editor.startAfresh = false
    editor.lastExecutedPath = project.path
    editor.lastExecutedProgram = compiled
    // a program in another language draws with that language's tags (`<es-texto>`) and says its tests' lines in it,
    // as `<SpellAppRunner>` runs it:  Spell UI defines the tags first (epic `spanish` P21)
    const lang = project.wordsLanguages[0]
    // the Inspector's words for its things:  a words file per language its files are in, the one it speaks first
    editor.programWords = wordsOfLanguages(project.wordsFiles.map((file) => SP.SpellWords.read(file.contents ?? "")))
    if (lang && lang !== "en") {
      const { RootLoader } = await import("spell/ui/components/ui-root")
      // oxlint-disable-next-line react-hooks/rules-of-hooks -- Spell UI's `useLanguage()` is no React hook
      await RootLoader.useLanguage(lang)
    }
    // while debugging, its debugging build, where each line of an action may stop (epic `editor` P33)
    const built = await debugging.buildFor(project, compiled)
    const sourceMap = built?.map ?? project.sourceMapFileFor(SP.targetFor(SP.RUNNING_TARGET)).contents ?? undefined
    // the page may have gone while its language loaded:  it starts afresh when one shows it again
    if (!isShowingApp(project)) {
      editor.startAfresh = true
      output.groupEnd()
      return
    }
    const place = appRoot
    const run = runtime.runApp(built?.code ?? compiled, {
      appRoot: place,
      coreUrl: runtimeUrl(),
      keepConsole: true,
      keepThings,
      onRestartNeeded: (reason) => editor.noteRestartNeeded(reason),
      loadImport: fetchCompiled,
      loadNative: fetchCodeFile,
      loadPack: loadPackOf,
      messages: lang ? SP.SpellWords.messagesFor(lang) : undefined,
      projectId: project.projectId,
      sourceMap,
      placesFrom: sourceMap,
      siteHost: runSite,
      // the editor's own Spell:  its views draw in the app pane's zones, its app never starts itself (T63)
      layout: editor.isEditorPiece(project)
    })
    editor.appRun = run
    const error = await run
    // its page went while it ran:  what it drew there goes with it
    if (appRoot !== place) unmountAppIn(place)
    editor.programRuns += 1
    output.groupEnd()
    if (error) output.error(appTexts.text("consoleFailed", words), error)
    else output.info(appTexts.text("consoleExecuted", words))
    if (!error) followOnceDrawn()
    editor.showOpenPage()
  }

  /**
   * Draw the page the open file holds, when it's a notebook page (epic `notebook` P3, J3):
   * a component's project holds several (Usage, Examples, API), and starts only one by itself.
   * - Its top-level page named for it (`counterNotebook` for `"counter notebook" is a notebook page`) is started,
   *   unless it's the one drawn already:  switching tabs draws the other page, with no restart.
   * - Nothing for any other file, or before the program has run.
   * - NEVER throws:  a failure is logged.
   */
  showOpenPage(): void {
    const { file } = editor
    // in Run, a site shows itself:  a page is reached through it, its first by its own address (epic `notebook` P10)
    if (editor.projectPage === "runner" && editor.project && editor.projectHasSite(editor.project)) return
    if (!appRuntime || !(file instanceof SP.SpellFile) || !NotebookPageCells.holdsNotebook(file)) return
    try {
      const name = P.camelCaseOf(NotebookPageCells.notebookNameIn(file).trim().replace(/\s+/g, "_"))
      const { core, Page } = appRuntime as unknown as { core: SpellRuntime["core"]; Page: abstract new () => object }
      const page = core.things.topLevel().find((each) => each.name === name && each.thing instanceof Page)?.thing
      const drawn = (core.appElement() as { spellRoot?: { app?: unknown } } | null)?.spellRoot?.app
      if (page && page !== drawn) (page as unknown as { start(): void }).start()
    } catch (error) {
      console.error(`couldn't draw the page of ${file.path}:`, error)
    }
  }

  /**
   * Run the program's tests, as `spell test` does (`testApp()`), on a copy of the runtime of their own:
   * the program the editor ran last, afresh, so the running app keeps its game
   * (epic `editor` P23;  the Code card's Tests band since I389).
   * - Answers how each went;  `undefined` when nothing has run yet.
   * - In dev, the copy is the runtime with a query of its own, so its modules are its own (`runtimeCopyInDev()`).
   * - NEVER throws:  a copy that won't load answers its error as the run's `problem`.
   */
  async runTests(): Promise<TestRun | undefined> {
    const compiled = editor.lastExecutedProgram
    const project = editor.project
    if (!compiled || !project) return undefined
    try {
      testsCopy ??= import.meta.env.DEV
        ? (import(/* @vite-ignore */ `${runtimeUrl()}${TESTS_COPY}`) as Promise<SpellRuntime>).then((runtime) => ({
            runtime,
            coreUrl: `${runtimeUrl()}${TESTS_COPY}`
          }))
        : loadRuntime(runtimeUrl())
      const { runtime, coreUrl } = await testsCopy
      const lang = project.wordsLanguages[0]
      const messages = lang ? SP.SpellWords.messagesFor(lang) : undefined
      return await runtime.testApp(compiled, {
        coreUrl,
        loadImport: fetchCompiled,
        loadNative: fetchCodeFile,
        loadPack: loadPackOf,
        messages
      })
    } catch (problem) {
      testsCopy = undefined
      return { problem: problem instanceof Error ? problem.message : String(problem), results: [] }
    }
  }

  /** Timer id for a pending `compileAppSoon()`, if any. */
  compileAppSoonTimer: ReturnType<typeof setTimeout> | undefined = undefined
  /**
   * Compile after `delay` seconds, as typing pauses:  nothing saved, the program not printed (`compileApp()`'s `way`).
   * - NEVER throws:  a failure is shown.
   */
  compileAppSoon(delay: number = 1): void {
    editor.clearCompileAppSoon()
    editor.compileAppSoonTimer = setTimeout(
      () => void editor.compileApp("as typing pauses").catch(editor.showError),
      delay * 1000
    )
  }
  /** Cancel pending `compileAppSoon()` timer, if any. */
  clearCompileAppSoon(): void {
    if (editor.compileAppSoonTimer) {
      clearTimeout(editor.compileAppSoonTimer)
      editor.compileAppSoonTimer = undefined
    }
  }

  ////////////////
  // ## Running
  ////////////////

  /**
   * Has the runtime programs run on loaded?  See `loadRuntime()`.
   * - The runtime itself is NOT spell state:  read it with `runtimeCore()` / `runtimeConsole()`.
   */
  @prop({ type: "choice", default: false })
  accessor runtimeLoaded!: boolean

  /**
   * The runtime programs run on, loaded the first time it's asked for.
   * - ONE for the page:  the editor runs one program at a time.
   * - Where it's loaded from (see `runtimeUrl()`):
   *   - dev:  `src/runner/spellRuntime.ts`, as vite serves it
   *   - a build:  its own `spell-runtime.js`, see `vite.config.ts`
   * - SIDE EFFECT:  parse errors show on its console, as program output does -- see `SP.SpellFile.errorConsole`.
   */
  loadRuntime(): Promise<SpellRuntime> {
    loadingRuntime ??= (import(/* @vite-ignore */ runtimeUrl()) as Promise<SpellRuntime>).then((runtime) => {
      appRuntime = runtime
      SP.SpellFile.errorConsole = runtime.core.console
      editor.runtimeLoaded = true
      return runtime
    })
    return loadingRuntime
  }

  /**
   * The open project parsed on the page, for a console line to read in its scope (`runInConsole()`):
   * where the language worker parses it, the page parses it only for that (epic `solid-2-final` T36), the first time
   * in full, after that only what was typed since.
   * - The step debugger's build is written from it too (`debugging.buildFor()`, epic `solid-2-final` P37).
   * - NEVER throws:  a parse that fails leaves Spell's own rules, and says why in devtools.
   */
  async parsedForConsole(): Promise<void> {
    const { project } = editor
    if (!project) return
    try {
      if (project.scope) await project.parseWaitingText()
      else await project.parse()
    } catch (error) {
      console.error("editor.parsedForConsole():  couldn't parse", project.projectId, error)
    }
  }

  /**
   * Run a line of Spell typed into the console on the running app, as the browser's console runs a line on its page
   * (the Spell Console, epic `editor` P32;  Q38):  the app's things are the running ones, kept, and what it changes stays.
   * - Read as `spell repl` reads a line (`SP.parseLine()`), in the open project's scope (`parsedForConsole()`):
   *   its types, things and actions are known, and what earlier lines declared (`x is 3`, then `x + 4`).
   * - Logged on the program's console:  the line as typed, then its value, or why not, in red.
   * - Nothing running yet:  Spell's own rules alone, and only the runtime's names.
   * - NEVER throws:  what goes wrong is the console's red line, and the app keeps running.
   */
  async runInConsole(text: string): Promise<void> {
    const line = text.trim()
    if (!line) return
    const runtime = await editor.loadRuntime()
    const output = runtime.core.console
    output.typed(line)
    // the page's own copy of the grammar, on this first use:  the worker holds the editor's (epic `solid-2-final` P20)
    await SP.loadGrammar()
    await editor.parsedForConsole()
    const parsed = SP.parseLine(line, consoleScopeFor(editor.project), { commit: true })
    if (parsed.error !== undefined || parsed.compiled === undefined) {
      // nothing read at all:  the parser's "Doesn't parse as statement or expression" is its own words, not a reader's
      const notRead = !parsed.tree.length && parsed.error !== undefined
      output.error(notRead ? appTexts.text("consoleLineNotRead") : (parsed.error ?? appTexts.text("consoleLineNotRun")))
      return
    }
    try {
      output.answer(await runtime.runLine(parsed.compiled))
    } catch (error) {
      output.error(error instanceof Error ? error.message : String(error))
    }
  }

  /**
   * Set where the running app draws:  `<AppRoot>` hands it over, as a ref.
   * - NOT spell state.
   * - A new place while a program's compiled, e.g. moving from Edit to Run:  the program starts again there,
   *   afresh (`executeCompiledApp()`), as moving to the same project doesn't recompile it.
   *   - Afresh:  a run that carries its things over skips starting its app, so the new place would stay empty.
   */
  setAppRoot(element: HTMLElement | null): void {
    // the old page's `<AppRoot>` may have let go first (`releaseAppRoot()`):  any element but the current is new
    const isNewPlace = !!element && element !== appRoot
    appRoot = element ?? undefined
    if (isNewPlace && editor.project?.compiled) {
      editor.startAfresh = true
      void editor.executeCompiledApp().catch(editor.showError)
    }
  }
  /**
   * Forget `element` as where the running app draws -- if it still is:  `<AppRoot>`'s cleanup.
   * - Why "if":  moving between the editor and the runner,
   *   the old page's cleanup may run AFTER the new page's `<AppRoot>` handed its own over,
   *   which must not be forgotten.
   * - SIDE EFFECT:  takes down the app drawn in `element`, either way:  its drawing, its Solid root, its keys
   *   (`core.mountApp()`), never left running in an element no page shows (I254).
   */
  releaseAppRoot(element: HTMLElement): void {
    if (appRoot === element) appRoot = undefined
    unmountAppIn(element)
  }

  ////////////////
  // ## The Reference, and the Inspector's words
  ////////////////

  /**
   * Scope tree of current `project`, for the Reference tab and the add menu's This app -- see `LSP.ScopeExplorer`.
   * - Worked out again after each compile, by `refreshScopes()`.
   * - `undefined` until the editor's language service has loaded, with CodeMirror.
   */
  @prop()
  accessor scopeTree: LSP.ScopeNode | undefined

  /**
   * Spell's words for the members of the running program's types, for the Inspector -- see `SP.SpellWords`.
   * - From the project's own words files, read as each run starts.
   */
  @prop()
  accessor programWords: SP.SpellWordsData | undefined

  /**
   * Hand over the scope explorer on the editor's in-page language service:  `LazyCodeMirror` does, once it loads.
   * - NOT spell state.
   * - Handed over, not made here:  `spell/app/lsp` is in CodeMirror's lazy chunk, and `editor.ts` is in the main one.
   * - SIDE EFFECT:  works out the current project's tree at once.
   */
  setScopeExplorer(explorer: LSP.ScopeExplorer): void {
    scopeExplorer = explorer
    void editor.refreshScopes()
  }

  /**
   * Compile `project` again, taken from the compile cache, for what reads its parse and each file's compile:
   * the side bar, the Types tab, the code's marks, the compiled-code pane (`compiled`, `codeWithMapFor()`).
   * - Not from the cache, and saving nothing:  the running app keeps the cached program, which this compile matches.
   * - In the language worker where it compiles the project (`compileElsewhere`, epic `solid-2-final` T36):
   *   the page takes what it wrote, and parses nothing itself;  else on the page.
   * - A compile that fails still leaves a parse, so hover and go to definition work before the first edit (I127).
   * - NEVER throws:  a parse error shows on its line, as a compile's would;  anything else goes to devtools.
   */
  async compileBehind(project: SP.SpellProject): Promise<void> {
    try {
      const elsewhere = await editor.compileElsewhere?.(project)
      if (elsewhere) await project.takeCompiled(elsewhere, { save: false })
      else await project.compile(undefined, { save: false, cached: false })
    } catch (error) {
      console.error("editor.compileBehind():  couldn't compile", project.projectId, error)
      if (project.needsFullParse) {
        await project.parse().catch((parseError: unknown) => {
          console.error("editor.compileBehind():  couldn't parse", project.projectId, parseError)
        })
      }
    }
    editor.edits++
    await editor.refreshScopes()
    void editor.offerUpgrade(project).catch((error) => editor.showError(error))
  }

  /**
   * Work out current `project`'s scope tree again, into `scopeTree`:  after each compile.
   * - Asked of the code's language service (`spell/scopes`, `askLanguage`):  the language worker's where it parses
   *   the project, so the page parses neither it nor what it imports for the Types tab (epic `solid-2-final` T36).
   * - Else from the page's own parse:  the projects it imports compiled parsed first, once each, to show their sources
   *   (see `LSP.ScopeExplorer`).
   * - NEVER throws:  a tree that can't be worked out keeps the last one, and says why in devtools.
   */
  async refreshScopes(): Promise<void> {
    const { project } = editor
    const explorer = scopeExplorer
    if (!project || !explorer) return
    try {
      const file = editor.languageFileOf(project)
      if (editor.askLanguage && file) {
        const tree = await editor.askLanguage(file, "spell/scopes", {})
        // another project shown meanwhile, or its text changed as it asked:  the next refresh brings it
        if (tree && project === editor.project) editor.scopeTree = tree
        return
      }
      // its class's static, through the instance:  `editor.ts` imports LSP's TYPES only, see `setScopeExplorer()`
      const { importedProjects } = explorer.constructor as typeof LSP.ScopeExplorer
      for (const imported of importedProjects(project)) {
        if (parsedImports.has(imported)) continue
        await imported.parse()
        parsedImports.add(imported)
      }
      // another project shown meanwhile:  its own refresh is on the way
      if (project !== editor.project) return
      editor.scopeTree = explorer.tree(project)
    } catch (error) {
      console.error("editor.refreshScopes():  couldn't work out the scope tree", error)
    }
  }

  /**
   * Details of node or member `path` of the Reference tab's tree -- `null` if it isn't in the last tree.
   * - An arrow:  `<SpellReference>` calls it as is.
   */
  scopeDetails = async (path: string): Promise<LSP.ScopeDetails | null> => {
    const { project } = editor
    if (!project || !scopeExplorer) return null
    const file = editor.languageFileOf(project)
    if (editor.askLanguage && file) return (await editor.askLanguage(file, "spell/scopeDetails", { path })) ?? null
    return scopeExplorer.details(project, path)
  }

  /** The file of `project` its language service is asked about:  the one shown, else its first spell file. */
  languageFileOf(project: SP.SpellProject): SP.SpellFile | undefined {
    const { file } = editor
    return file instanceof SP.SpellFile && file.project === project ? file : project.spellFiles[0]
  }

  /**
   * Show the place a Reference link points to, e.g. `spell:/@spell/examples/Solitaire/Card.spell#L12`.
   * - The editor's own addresses (`AppAddresses`):  `spell:/<file.path>`, then the line, if any.
   * - Anything else opens in a new browser tab, e.g. a link in a docstring.
   */
  openScopeLink = (href: string): void => {
    const [, encodedPath, line] = href.match(/^spell:\/([^#]*)(?:#L(\d+))?/) ?? []
    if (encodedPath === undefined) {
      window.open(href, "_blank", "noopener")
      return
    }
    const at = { line: Math.max(Number(line ?? 1) - 1, 0), ch: 0 }
    void editor.showFileAt(decodeURIComponent(encodedPath), { anchor: at, head: at })
  }

  ////////////////
  // ## Projects actions
  ////////////////

  /**
   * Where a new project goes:  the current group;
   * in the static build always the visitor's own, the only one they can add to.
   */
  get rootForNew(): SPACES.SpellProjectRoot {
    return isStaticBuild ? SPACES.SpellProjectRoot.projects : editor.projectRoot!
  }

  /** Can the current `project` be renamed, deleted or given files?  In the static build, only a visitor's own. */
  get canChangeProject(): boolean {
    return editor.canChangeIn(editor.projectRoot)
  }

  /** Can a project of group `projectRoot` be renamed, deleted or given files?  In the static build, only a visitor's own. */
  canChangeIn(projectRoot: SPACES.SpellProjectRoot | undefined): boolean {
    return !isStaticBuild || projectRoot === SPACES.SpellProjectRoot.projects
  }

  /**
   * Make a project of the person's own from starter program `starter`, with no question asked, and show it.
   * - Not one of their apps until they change it, and gone if they leave it untouched (`leaveProject()`).
   * - Its code closed, as every project opens (epic `editor` I387;  the cards but Blank opened theirs, epic `mockup`
   *   T50, until then):  never what a thrown-away project at the same address had (J217)
   */
  async startFrom(starter: SPACES.StarterProgram): Promise<void> {
    try {
      const project = await SPACES.SpellProjectRoot.projects.createFrom(starter, { untouched: !isStaticBuild })
      // a fresh start's own, never what a thrown-away project at the same address had (J217)
      await editor.showCodeOf(project.path, false)
      editor.showEditor(project.path)
      editor.showKept()
    } catch (error) {
      editor.showError(error)
    }
  }

  /** Show or close project `path`'s code:  loaded with the page's UI, which `editor` stays free of until it needs it. */
  private async showCodeOf(path: string, shown: boolean): Promise<void> {
    const { CodeShown } = await import("spell/app/app/solid/EditorMode")
    CodeShown.set(path, shown)
  }

  /**
   * Make the person's own copy of built-in project `sourceId`, with no question asked, and show it.
   * - Not one of their apps until they change it, and gone if they leave it untouched (`leaveProject()`).
   */
  async startFromCopy(sourceId: string): Promise<void> {
    try {
      const project = await SPACES.SpellProjectRoot.projects.copyHere(sourceId, { untouched: !isStaticBuild })
      editor.showEditor(project.path)
      editor.showKept()
    } catch (error) {
      editor.showError(error)
    }
  }

  /**
   * The person is leaving `project` (default:  the one shown) for another, or for the home page:
   * one made from a start card and not kept yet (`SPACES.UnsavedApp`, epic `mockup` I42) goes, or is asked about.
   * - An example or a guide with your draft:  "Keep your changes?" (`askAboutExample()`, epic `mockup` T52).
   * - Untouched, nothing typed:  deleted, no question asked.
   * - Changed, with no version saved:  "Save your draft?";  Don't Save Draft deletes it, Save Draft (and Escape)
   *   keeps it for good, edits not saved yet saved first.
   * - Any other project:  nothing happens.
   * - An edit AutoSave was still waiting to keep is kept first, so it counts as a change.
   * - Once at a time for each project:  the home page and the next project shown may both ask.
   * - Not in the static build, whose projects are the visitor's own, in their browser.
   * - NEVER throws:  a failure is shown.
   */
  async leaveProject(project = editor.project): Promise<void> {
    const projectRoot = SPACES.SpellProjectRoot.projects
    // an example's draft was asked about before the address changed (`asksBeforeLeaving()`):
    // this only catches a leave no route saw, which can't stay
    if (project && !isStaticBuild && SPACES.isExampleProject(project.path)) {
      await editor.askAboutExample(project, "leaving")
      return
    }
    if (!project || isStaticBuild || !project.path.startsWith(`${projectRoot.path}/`)) return
    if (leavingProjects.has(project.path)) return
    leavingProjects.add(project.path)
    try {
      const unsavedEdits = () => project.files.filter((file) => file.isDirty && !editor.isLocked(file))
      if (editor.isAutoSaving) await editor.saveFiles(unsavedEdits())
      const unsaved = await projectRoot.unsavedNow(project.path)
      if (!unsaved) return
      if (unsaved === "untouched" && !unsavedEdits().length) return await editor.deleteUnkept(project)
      const name = project.title
      const dontSave = await editor.confirm({
        header: appTexts.text("keepAppHeading", { name }),
        message: appTexts.text("keepAppMessage"),
        ok: appTexts.text("keepAppDontSave"),
        cancel: appTexts.text("keepAppSave"),
        danger: true
      })
      if (dontSave) {
        await editor.deleteUnkept(project)
        editor.showNotice(appTexts.text("appNotKept", { name }))
      } else {
        await editor.saveFiles(unsavedEdits())
        await projectRoot.markUnsaved(project.path, null)
      }
    } catch (error) {
      editor.showError(error)
    } finally {
      leavingProjects.delete(project.path)
    }
  }

  /**
   * Would leaving the current project for address `to` ask about your draft of it first (`askAboutExample()`)?
   * - Only an example or a guide (`SPACES.isExampleProject()`) with your draft, or an edit not saved yet.
   * - Not for another address of the same project:  another file, Run or Edit, its site editor.
   * - Asked by the editor page's route as the address is about to change (`<ProjectPageRoute>`), so it can stay.
   */
  asksBeforeLeaving(to: string): boolean {
    const { project } = editor
    if (!project || isStaticBuild || !SPACES.isExampleProject(project.path)) return false
    const address = decodeURIComponent(new URL(to, globalThis.location?.href ?? "http://localhost/").pathname)
    if (address.endsWith(`/${project.path}`) || address.includes(`/${project.path}/`)) return false
    return !!editor.draftedFiles?.length || project.files.some((file) => file.isDirty && !editor.isLocked(file))
  }

  /**
   * Example `project` (`SPACES.isExampleProject()`) has your draft:  ask what to keep, in one dialog (epic `mockup` T52).
   * - Asked as you leave it, BEFORE the address changes (`asksBeforeLeaving()`), and on Save (⌘S, `saveDraft()`).
   * - Answers whether to go on:  `false` stays where you are, the draft as it was.
   * - The buttons, left to right (Owen, epic `mockup` P24):  Update the Example alone on the left;
   *   then Cancel, Discard Changes, Save in My Apps.
   * - "Update the Example", only for whoever may publish it (a manager of `@spell`, `mayPublish`):
   *   after a second question, your draft becomes the example's own files, for everyone;  no to it stays.
   * - Cancel, Escape or the close ✕:  stays.
   * - Discard Changes:  after "are you sure?", your draft goes;  Keep Editing stays.
   * - "Save in My Apps", focused:  a copy in your own space with your draft in it, `owen@spell/Solitaire` or the next
   *   free name;  the example is back as everyone sees it, for you too.
   *   Saving, the copy is shown;  leaving, it waits in your apps.
   * - An edit not saved yet counts:  kept into the draft first, unless you discard.
   * - Nothing to ask (no draft, the static build, asked already):  `true`.
   * - NEVER throws:  a failure is shown, and you stay.
   */
  async askAboutExample(project: SP.SpellProject, when: "leaving" | "saving"): Promise<boolean> {
    if (isStaticBuild || leavingProjects.has(project.path)) return true
    leavingProjects.add(project.path)
    try {
      const unsavedEdits = () => project.files.filter((file) => file.isDirty && !editor.isLocked(file))
      if (editor.isAutoSaving || when === "saving") await editor.saveFiles(unsavedEdits())
      const files = new SPACES.ProjectFiles(project)
      const { drafts, mayPublish } = await files.drafts()
      if (!drafts.length && !unsavedEdits().length) return true
      const name = project.title
      const answer = await editor.askWithChoices<ExampleChoice>({
        header: appTexts.text("keepExampleHeading", { name }),
        message: appTexts.text(mayPublish ? "keepExampleMessageSpell" : "keepExampleMessage", { name }),
        choices: [
          ...(mayPublish ? [{ value: "update" as const, text: appTexts.text("keepExampleUpdate"), apart: true }] : []),
          { value: "discard", text: appTexts.text("keepExampleDiscard"), color: "negative" },
          { value: "mine", text: appTexts.text("keepExampleAsMine"), color: "primary" }
        ],
        cancel: appTexts.text("cancel")
      })
      if (answer === "discard") {
        const sure = await editor.confirm({
          header: appTexts.text("discardExampleHeading", { name }),
          message: appTexts.text("discardExampleMessage", { name }),
          ok: appTexts.text("discardExampleOk"),
          cancel: appTexts.text("discardExampleKeepEditing"),
          danger: true
        })
        if (!sure) return false
        await editor.discardExampleDraft(project, files)
        editor.showNotice(appTexts.text("exampleDraftDiscarded", { name }))
        return true
      }
      if (answer === "mine") {
        await editor.saveFiles(unsavedEdits())
        const copy = await SPACES.SpellProjectRoot.projects.copyHere(project.path, { withDraft: true })
        await editor.readExampleAgain(project, drafts)
        if (when === "saving") editor.showEditor(copy.path)
        editor.showNotice(appTexts.text("exampleSavedAsApp", { name: copy.title }))
        return true
      }
      if (answer === "update") {
        const sure = await editor.confirm({
          header: appTexts.text("updateExampleHeading", { name }),
          message: appTexts.text("updateExampleMessage", { name }),
          ok: appTexts.text("keepExampleUpdate"),
          danger: true
        })
        if (!sure) return false
        await editor.saveFiles(unsavedEdits())
        await files.publish()
        await editor.readExampleAgain(project, drafts)
        editor.showNotice(appTexts.text("exampleUpdated", { name }))
        return true
      }
      return false
    } catch (error) {
      editor.showError(error)
      return false
    } finally {
      leavingProjects.delete(project.path)
    }
  }

  /** Example `project`'s draft gone, every file of it read again as everyone sees it, edits not saved yet too. */
  private async discardExampleDraft(project: SP.SpellProject, files: SPACES.ProjectFiles): Promise<void> {
    for (const file of project.files) editor.forgetWaitingKeep(file)
    const { drafts } = await files.drafts()
    for (const { filePath } of drafts) await files.discard(filePath)
    const dirty = project.files
      .filter((file) => file.isDirty)
      .map((file) => ({ filePath: file.path.slice(project.path.length) }))
    await editor.readExampleAgain(project, [...drafts, ...dirty])
  }

  /**
   * Read the files of `drafts` of example `project` again, now its draft is gone:  so the example shows as everyone
   * sees it, whether it's still open or opened again later.
   */
  private async readExampleAgain(project: SP.SpellProject, drafts: { filePath: string }[]): Promise<void> {
    const filePaths = [...new Set(drafts.map(({ filePath }) => filePath))]
    if (editor.project === project) return await editor.reloadFiles(filePaths)
    for (const filePath of filePaths) {
      const file = project.getFile(filePath)
      if (file) await editor.readAgain(file)
    }
  }

  /** Save each of `files` now, an edit AutoSave was waiting to keep among them. */
  private async saveFiles(files: SP.AnySpellFile[]): Promise<void> {
    for (const project of new Set(files.map((file) => file.project))) project.takeWaitingText()
    for (const file of files) {
      editor.forgetWaitingKeep(file)
      await file.save(undefined)
    }
  }

  /**
   * Delete project `project`, made from a start card and not kept (`leaveProject()`).
   * - Its edits still waiting to be kept go first:  kept after, they'd make its folder again.
   */
  private async deleteUnkept(project: SP.SpellProject): Promise<void> {
    for (const file of project.files) editor.forgetWaitingKeep(file)
    await SPACES.SpellProjectRoot.projects.deleteApp(project.path)
  }

  /**
   * Save a project as a zip, `<Project>.zip`, in the browser's downloads:  `importApp()` reads it back.
   * - `project`:  which one, e.g. a home page card's (epic `mockup` T47);  none:  the open one.
   * - Every file of it, pictures too, at their paths, in a folder of its name:  see `SPACES.projectArchiveZip()`.
   * - NEVER throws:  a failure is shown.
   */
  async exportApp({ project: _project }: ProjectAction = {}): Promise<void> {
    if (!_project && !editor.project) return
    try {
      const { project, projectRoot } = editor.actionOn(_project)
      // a card's project:  its index read first, for its files
      if (!project.isLoaded) await project.load(undefined)
      const archive = await projectRoot.exportApp(project)
      const zip = await SPACES.projectArchiveZip(archive)
      const url = URL.createObjectURL(new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }))
      const link = document.createElement("a")
      link.href = url
      link.download = `${archive.name}${SPACES.PROJECT_ARCHIVE_EXTENSION}`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      editor.showError(error)
    }
  }

  /**
   * Ask for a zip `exportApp()` wrote (or an old `.spell.json`), make a project of the person's own from it,
   * and show it.
   * - NEVER throws:  a failure is shown;  cancelling the file picker does nothing.
   */
  importApp(): Promise<void> {
    return new Promise((resolve) => {
      const input = document.createElement("input")
      input.type = "file"
      input.accept = [
        SPACES.PROJECT_ARCHIVE_EXTENSION,
        "application/zip",
        SPACES.OLD_PROJECT_ARCHIVE_EXTENSION,
        "application/json"
      ].join(",")
      input.addEventListener("cancel", () => resolve())
      input.addEventListener("change", () => {
        void editor.importFile(input.files?.[0]).finally(resolve)
      })
      input.click()
    })
  }

  /**
   * The file a person chose for `importApp()`.
   * - The static build keeps text alone:  a picture in it is left out there.
   * - NEVER throws:  a failure is shown.
   */
  private async importFile(file: File | undefined): Promise<void> {
    if (!file) return
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const archive = await SPACES.projectArchiveFrom(file.name, bytes).catch(() => {
        throw new UIError(appTexts.text("notAProjectFile", { file: file.name }))
      })
      const keep = isStaticBuild ? "text" : "everything"
      const project = await SPACES.SpellProjectRoot.projects.importApp(archive, { keep })
      editor.showEditor(project.path)
      editor.showKept(appTexts.text("importedApp", { name: project.projectName! }))
    } catch (error) {
      editor.showError(error)
    }
  }

  /**
   * Say `message`;  the first time a visitor makes something in the static build, say where it's kept instead.
   * - Once, and not as a banner:  it matters only because clearing the site's data loses the work.
   */
  showKept(message?: string): void {
    if (isStaticBuild && editorPrefs.get(KEPT_NOTE_PREF) !== true) {
      editorPrefs.set(KEPT_NOTE_PREF, true)
      editor.showNotice(appTexts.text("keptInBrowser"))
    } else if (message) editor.showNotice(message)
  }
  /** Create a new project under `SPACES.SpellProjectRoot.projects`. */
  createProject(projectId?: string): Promise<void> {
    return editor.createApp(SPACES.SpellProjectRoot.projects, projectId)
  }

  ////////////////
  // ## Examples actions
  ////////////////
  /** Create a new example under `SPACES.SpellProjectRoot.examples`. */
  async createExample(projectId?: string): Promise<void> {
    return editor.createApp(SPACES.SpellProjectRoot.examples, projectId)
  }

  ////////////////
  // ## Guides actions
  ////////////////
  /** Create a new guide under `SPACES.SpellProjectRoot.guides`. */
  async createGuide(projectId?: string): Promise<void> {
    return editor.createApp(SPACES.SpellProjectRoot.guides, projectId)
  }

  ////////////////
  // ## File actions
  ////////////////

  /**
   * "Save" (⌘S), and Publish's first step:  every file of current `project` with edits not saved, and the file open.
   * - Owen, epic `mockup`:  "`Save` should save all open files".
   * - A locked page's file is never saved (`isLocked()`):  its edits are try-outs.
   * - An edit AutoSave was still waiting to keep is saved now, once.
   */
  async saveAll(): Promise<void> {
    const { file, project } = editor
    // the text typed, from the code editor holding it (`SpellProject.textLater()`)
    project?.takeWaitingText()
    const files = new Set(project?.files.filter((each) => each.isDirty))
    if (file) files.add(file)
    for (const each of files) {
      if (!each.isLoaded || editor.isLocked(each)) continue
      editor.forgetWaitingKeep(each)
      await each.save(undefined)
    }
    // what the compiles as typing paused built, kept in memory till now (`compileApp()`)
    if (project && !isStaticBuild) {
      await project.saveUnsavedOutput()
      forgetCompiled(project.projectId)
    }
    await editor.saveSideBarEdits()
    await editor.refreshDrafts()
  }

  /**
   * "Save" (⌘S):  `saveAll()`;
   * then, in an example or a guide with your draft, what to keep (`askAboutExample()`, epic `mockup` T52).
   * - NEVER throws:  a failure is shown.
   */
  async saveDraft(): Promise<void> {
    try {
      await editor.saveAll()
      const { project } = editor
      if (project && SPACES.isExampleProject(project.path)) await editor.askAboutExample(project, "saving")
    } catch (error) {
      editor.showError(error)
    }
  }

  /** Has the file open, or any other file of current `project`, edits not saved?  Lights Save. */
  get hasUnsavedEdits(): boolean {
    void editor.edits
    return !!editor.file?.isDirty || !!editor.project?.files.some((file) => file.isDirty)
  }

  /**
   * Is `file` a LOCKED page's (`"x" is a locked page`, `"x" is a locked notebook page`;  epic `notebook` P3)?
   * - Then nothing ever saves it, for anyone:  every edit is a try-out, gone on reload or the editor's Reset.
   * - The ONE check that keeping (`keepEdit()`), saving (`saveAll()`) and so publishing (`publish()`) all ask.
   * - Read from the file's text as it is now (`NotebookPageCells.holdsLockedPage()`):
   *   locking or unlocking is a page's own step, which saves itself (`NotebookController.setLocked()`).
   */
  isLocked(file: SP.AnySpellFile): boolean {
    return file instanceof SP.SpellFile && file.form === "page" && NotebookPageCells.holdsLockedPage(file)
  }

  /**
   * Save what the side bar changed, in files not showing too:  a change there doesn't say which file it's in,
   * so Save can't ask people to go and show it.
   * - Files only typed in wait for their own Save, as ever;  a locked page's never save.
   */
  private async saveSideBarEdits(): Promise<void> {
    const files = [...editor.filesEditedFromSideBar].filter(
      (file) => file !== editor.file && file.isDirty && !editor.isLocked(file)
    )
    editor.filesEditedFromSideBar.clear()
    for (const file of files) await file.save(undefined)
  }

  /** The files the side bar has changed since the last Save:  see `saveSideBarEdits()`. */
  private readonly filesEditedFromSideBar = new Set<SP.AnySpellFile>()

  /**
   * File › "Revert Changes to <file>" (⇧⌘R):
   * current `file`'s changes go, as one step ⌘Z undoes (Owen, epic `mockup`).
   * - AutoSave off:  back to what was last saved, your draft if you have one (`revertToSaved()`).
   * - AutoSave on, where every edit is kept as it's made:
   *   back to what's published, your draft gone (`discardChanges()`).
   * - In the public preview, either way:  back to where it was when the project was opened.
   * - Nothing to revert in that mode (`canRevertChanges`):  nothing happens.
   * - NEVER throws:  a failure is shown.
   */
  async revertChanges(): Promise<void> {
    if (!editor.canRevertChanges) return
    if (isStaticBuild || editor.isAutoSaving) return await editor.discardChanges()
    await editor.revertToSaved()
  }

  /**
   * Has current `file` anything to revert (`revertChanges()`)?  Follows its text.
   * - AutoSave off:  edits not saved.
   * - AutoSave on:  your draft of it, or an edit not kept yet.
   * - In the preview:  a difference from where it started.
   */
  get canRevertChanges(): boolean {
    void editor.edits
    const { file } = editor
    if (!file) return false
    if (isStaticBuild) return editor.canDiscardChanges
    return editor.isAutoSaving ? editor.canDiscardChanges : file.isDirty
  }

  /**
   * Current `file` back to what was last saved:  your draft of it if you have one, else what's published.
   * - One step of `editor.history`, so ⌘Z brings the edits back.
   * - NEVER throws:  a failure is shown.
   */
  private async revertToSaved(): Promise<void> {
    const { file } = editor
    if (!file) return
    try {
      editor.forgetWaitingKeep(file)
      // the server answers the editor your draft first, else the public file
      const saved = await LoadableFile.fetch<string>({ url: SP.SpellUrls.fileUrl(file.path), format: "text" })
      editor.putBack(file, saved, appTexts.text("revertChanges"))
    } catch (error) {
      editor.showError(error)
    }
  }

  /**
   * Your draft of current `file` goes, back to what's published (epic `editor` P24):  Revert Changes with AutoSave on.
   * - What `discardDraftOf()` does, for the file showing.
   * - NEVER throws:  a failure is shown.
   */
  async discardChanges(): Promise<void> {
    if (editor.file) await editor.discardDraftOf(editor.file.path)
  }

  /**
   * Your draft of the file at `path` (`SpellFile.path`) of current `project` goes, back to what's published:
   * the file showing's (`discardChanges()`), or any tab's, by its pen's tip's Discard changes (epic `editor` I92).
   * - One step of `editor.history`, so ⌘Z brings the changes back:
   *   discarding can't lose work (with AutoSave on, the next keep makes them your draft again).
   * - In the public preview, which keeps a visitor's edits in their browser:  back to where the file was when the
   *   project was opened (`StartingPoints`), as before drafts.
   * - Drawn as any other edit is:  the running app stays up.
   * - A path that isn't a file of the project:  nothing happens.
   * - NEVER throws:  a failure is shown.
   */
  async discardDraftOf(path: string): Promise<void> {
    const { project } = editor
    const file = project?.getFile(new SP.SpellLocation(path).filePath!)
    if (!file || !project) return
    let start = startingPoints.of(file.path)
    if (!isStaticBuild) {
      try {
        editor.forgetWaitingKeep(file)
        const filePath = new SP.SpellLocation(file.path).filePath!
        if (editor.hasDraft(file)) await new SPACES.ProjectFiles(project).discard(filePath)
        start = await LoadableFile.fetch<string>({ url: SP.SpellUrls.fileUrl(file.path), format: "text" })
      } catch (error) {
        return editor.showError(error)
      } finally {
        await editor.refreshDrafts()
      }
    }
    if (start !== undefined) editor.putBack(file, start, appTexts.text("revertChanges"))
  }

  /**
   * Put `text` in place of `file`'s, as one step of `editor.history` titled `title`, then compile:
   * what Revert Changes and Delete Draft do to each file.
   * - Inside an open transaction (`history.transaction()`):  it joins that step.
   * - SIDE EFFECT:  `file` has nothing to save after (`isDirty`), as `text` is what's kept;  not in the preview.
   */
  private putBack(file: SP.AnySpellFile, text: string, title: string): void {
    if (text === file.contents) {
      if (!isStaticBuild) file.isDirty = false
      editor.edits++
      return
    }
    const before = file.contents ?? ""
    const { span, newText } = SourceEdits.editBetween(before, text)
    editor.clearCompileAppSoon()
    editor.history.change(
      { file, at: span.start, before: before.slice(span.start, span.end), after: newText },
      { title, live: () => void editor.compileApp().catch(editor.showError) }
    )
    if (!isStaticBuild) file.isDirty = false
    editor.edits++
    void editor.compileApp().catch(editor.showError)
  }

  /** How many edits have reached a file's text:  a file's text isn't spell state, so a reader of it reads this too. */
  @prop({ type: "number", default: 0 })
  accessor edits!: number

  /**
   * Has current `file` anything to discard (`discardChanges()`)?  Follows its text.
   * - Your draft of it, or an edit not saved yet;  in the preview, a difference from where it started.
   */
  private get canDiscardChanges(): boolean {
    void editor.edits
    const { file } = editor
    if (!file) return false
    if (!isStaticBuild) return editor.hasDraft(file) || file.isDirty
    const start = startingPoints.of(file.path)
    return start !== undefined && start !== file.contents
  }

  ////////////////
  // ## Drafts, Publish and versions (epic `editor` P24)
  ////////////////

  /**
   * The files of current `project` you have a draft of, by path:  every save is your draft (the server's
   * `ProjectDrafts`), and Publish makes them public.
   * - Asked again after each save, Publish and Discard (`refreshDrafts()`);  none in the preview.
   */
  @prop()
  accessor draftedFiles: readonly string[] | undefined

  /**
   * May you make a new page in current `project`, by your role in its space (`canCreate`, a manager's;
   * epic `atmosphere` P25)?  "New File" shows only then.
   * - Asked with your drafts (`refreshDrafts()`);  yes until the server says, and always in the preview.
   */
  @prop({ type: "choice", default: true })
  accessor mayCreate!: boolean

  /**
   * May you draft and save current `project`'s pages and source:  design it (`canDesign`, epic `atmosphere` T47)?
   * - Yes for a manager of its space, or anyone its org lets design it, whatever their role there.
   * - Save shows only then, and so does a notebook page's lock (`NotebookController.mayLock()`).
   * - Asked with your drafts (`refreshDrafts()`);  yes until the server says, and always in the preview.
   */
  @prop({ type: "choice", default: true })
  accessor mayDesign!: boolean

  /**
   * May you publish current `project`'s pages, by your role in its space (`canPublish`, a manager's;
   * epic `atmosphere` P26)?  Publish shows only then.
   * - Asked with your drafts (`refreshDrafts()`);  yes until the server says, and always in the preview.
   */
  @prop({ type: "choice", default: true })
  accessor mayPublish!: boolean

  /**
   * The step Publish is on while it runs, for its button to say (`<PublishDraft>`;  epic `editor` T179):
   * `saving` your latest edits into your draft, then `publishing` it;  `undefined` while it doesn't run.
   * - A second Publish while one runs does nothing.
   */
  @prop()
  accessor publishing: "saving" | "publishing" | undefined

  /** Do you have a draft of `file`? */
  hasDraft(file: SP.AnySpellFile): boolean {
    return !!editor.draftedFiles?.includes(file.path)
  }

  /** Has the project anything you may publish?  Never in the preview, which has no server. */
  get canPublish(): boolean {
    return !isStaticBuild && editor.mayPublish && !!editor.draftedFiles?.length
  }

  /** Ask which files of current `project` you have drafts of.  NEVER throws:  a failure is logged. */
  async refreshDrafts(): Promise<void> {
    const { project } = editor
    if (!project || isStaticBuild) return
    try {
      const { drafts, mayCreate, mayDesign, mayPublish } = await new SPACES.ProjectFiles(project).drafts()
      if (editor.project !== project) return
      editor.draftedFiles = drafts.map(({ filePath }) => `${project.path}${filePath}`)
      editor.mayCreate = mayCreate
      editor.mayDesign = mayDesign
      editor.mayPublish = mayPublish
    } catch (error) {
      console.error("couldn't list your drafts:", error)
    }
  }

  /**
   * Publish:  your drafts of current `project` become its public files, and the project is kept as a new version.
   * - Your latest edits are saved first, so they're in your draft:  never a locked page's (`saveAll()`, `isLocked()`).
   * - A published file changed since your draft began (Q25):  both side by side first, `<PublishClash>`,
   *   to publish yours, with what you took from theirs block by block (T75), or start again from theirs.
   * - Its button says each step as it goes (`publishing`, T179):  "Saving your changes…", then "Publishing…".
   * - NEVER throws:  a failure is shown.
   */
  async publish(): Promise<void> {
    const { project } = editor
    if (!project || isStaticBuild || editor.publishing) return
    try {
      editor.publishing = "saving"
      await editor.saveAll()
      const files = new SPACES.ProjectFiles(project)
      const { drafts } = await files.drafts()
      if (!drafts.length) return editor.showNotice(appTexts.text("nothingToPublish"))
      const clashes = drafts.filter((draft) => draft.clashes)
      let taken: string[] = []
      if (clashes.length) {
        // the clash box asks:  the button isn't busy meanwhile
        editor.publishing = undefined
        const { openPublishClash } = await dialogs()
        const answer = await openPublishClash(clashes)
        if (!answer) return
        if (answer.choice === "theirs") {
          for (const { filePath } of clashes) await files.discard(filePath)
          return await editor.reloadFiles(clashes.map(({ filePath }) => filePath))
        }
        editor.publishing = "saving"
        taken = await editor.saveMerged(project, answer.merged)
      }
      editor.publishing = "publishing"
      const { published, version } = await files.publish({ anyway: clashes.length > 0 })
      if (taken.length) await editor.reloadFiles(taken)
      editor.showNotice(
        appTexts.text(published.length === 1 ? "publishedFile" : "publishedFiles", {
          count: published.length,
          version: version ?? ""
        })
      )
    } catch (error) {
      editor.showError(error)
    } finally {
      await editor.refreshDrafts()
      editor.publishing = undefined
    }
  }

  /**
   * Save each file of `merged` (by file path) whose text isn't your draft's:  what `<PublishClash>` took from theirs.
   * - Returns those files' paths, to read again once they're published (`reloadFiles()`).
   * - throws if a save does
   */
  private async saveMerged(project: SP.SpellProject, merged: Map<string, string>): Promise<string[]> {
    const taken: string[] = []
    for (const [filePath, text] of merged) {
      const file = project.getFile(filePath)
      if (!file || file.contents === text) continue
      editor.forgetWaitingKeep(file)
      await file.save({ contents: text })
      taken.push(filePath)
    }
    return taken
  }

  /**
   * Has current project a draft of yours, for the project menu's Delete Draft?  Never in the preview.
   */
  get canDeleteDraft(): boolean {
    return !isStaticBuild && !!editor.draftedFiles?.length
  }

  /**
   * The project menu's "Delete Draft":  every file of your draft back to what's published,
   * after asking (Owen, epic `mockup`).
   * - Edits not saved yet in those files go too.
   * - ONE step of `editor.history` (`history.transaction()`), so ⌘Z brings every file's changes back;
   *   with AutoSave on, they're kept as your draft again as they come back.
   * - NEVER throws:  a failure is shown.
   */
  async deleteDraft(): Promise<void> {
    const { project } = editor
    if (!project || !editor.canDeleteDraft) return
    const confirmed = await editor.confirm({
      header: appTexts.text("deleteDraftHeading"),
      message: appTexts.text("deleteDraftConfirm"),
      ok: appTexts.text("deleteDraftOk"),
      danger: true
    })
    if (!confirmed) return
    try {
      const files = new SPACES.ProjectFiles(project)
      const drafted = (editor.draftedFiles ?? []).map((path) => path.slice(project.path.length))
      for (const filePath of drafted) await files.discard(filePath)
      const published: [SP.AnySpellFile, string][] = []
      for (const filePath of drafted) {
        const file = project.getFile(filePath)
        if (!file) continue
        editor.forgetWaitingKeep(file)
        const url = SP.SpellUrls.fileUrl(file.path)
        published.push([file, await LoadableFile.fetch<string>({ url, format: "text", cache: "no-store" })])
      }
      const title = appTexts.text("deleteDraft")
      editor.history.transaction(title, () => {
        for (const [file, text] of published) editor.putBack(file, text, title)
      })
      editor.showNotice(
        appTexts.text(drafted.length === 1 ? "draftDeletedFile" : "draftDeletedFiles", { count: drafted.length })
      )
    } catch (error) {
      editor.showError(error)
    } finally {
      await editor.refreshDrafts()
    }
  }

  /**
   * The project's versions, newest first, to restore one:  it becomes your draft, and nothing is public until Publish.
   * - Drawn by the editor's Spell, its `versions box` (`openVersions()`, epic `editor` I115):
   *   how it looks is `SpellEditor.spell`'s;  what's listed and what its buttons do is here.
   * - The latest published version is chosen at first;  none yet, the box says so.
   * - With a draft, or edits not saved, "Save Current Changes" on the box's left keeps them as an entry of its own,
   *   never published (`ProjectFiles.keepDraft()`):  the list shows it at once, and the box stays open.
   * - A kept draft restores as any version does:  it's your draft again.
   * - `project`:  which one, e.g. a home page card's (epic `mockup` T47);  none:  the open one.
   *   Another's restore is its draft, there when it's opened;  "Save Current Changes" keeps only its drafts.
   * - NEVER throws:  a failure is shown.
   */
  async showVersions({ project: _project }: ProjectAction = {}): Promise<void> {
    if ((!_project && !editor.project) || isStaticBuild) return
    try {
      const { project, isOpen } = editor.actionOn(_project)
      const files = new SPACES.ProjectFiles(project)
      const { versions, drafts } = await files.drafts()
      const rowsFor = (list: SPACES.VersionJSON[]) =>
        list.map(({ name, at, draft }) => ({
          name,
          when: draft ? appTexts.text("keptDraftAt", { time: versionTime(at) }) : versionTime(at)
        }))
      const { openVersions } = await dialogs()
      await openVersions({
        versions: rowsFor(versions),
        chosen: (versions.find((version) => !version.draft) ?? versions[0])?.name,
        canKeep: drafts.length > 0 || (isOpen && editor.hasUnsavedEdits),
        restore: async (version) => {
          try {
            const drafted = await files.restore(version)
            if (isOpen) await editor.reloadFiles(drafted)
            editor.showNotice(
              appTexts.text(drafted.length === 1 ? "versionRestoredFile" : "versionRestoredFiles", {
                count: drafted.length,
                version
              })
            )
          } catch (error) {
            editor.showError(error)
          } finally {
            if (isOpen) await editor.refreshDrafts()
          }
        },
        keep: async () => {
          try {
            // edits not saved yet are part of what's kept:  saved into your draft first
            if (isOpen) await editor.saveAll()
            await files.keepDraft()
            return rowsFor((await files.drafts()).versions)
          } catch (error) {
            editor.showError(error)
            throw error
          } finally {
            if (isOpen) await editor.refreshDrafts()
          }
        }
      })
    } catch (error) {
      editor.showError(error)
    }
  }

  /** Read `filePaths` (from the project's folder) of current `project` again, then compile. */
  private async reloadFiles(filePaths: string[]): Promise<void> {
    const { project } = editor
    if (!project) return
    editor.clearCompileAppSoon()
    for (const filePath of filePaths) {
      const file = project.getFile(filePath)
      if (file) await editor.readAgain(file)
    }
    await editor.refreshDrafts()
    void editor.compileApp().catch(editor.showError)
  }

  /**
   * Read `file` again from the server, and parse what it says:  the next compile is of its text as read.
   * - A reload alone puts the text in the file, and its code editor, but parses nothing:
   *   the next compile ran the old parse (found in epic `notebook` P3:  a change from outside never drew).
   */
  private async readAgain(file: SP.AnySpellFile): Promise<void> {
    await file.reload()
    if (file instanceof SP.SpellFile) await file.project.updateText(file, file.contents ?? "")
    else file.project.updatedContentsFor(file)
  }

  /**
   * Watch the open file for a change from OUTSIDE the editor (another window, an agent, git),
   * and hand a changed one to `reloadFiles()`.
   * - The page server tells the editor when one of the open project's files changes, over its live channel
   *   (`watchServerFiles()`).
   *   The file is read again only then, and when the page shows again.
   *   - The editor joins that channel through vite's proxy (`joinLiveChannel()`):
   *     vite serves its page, not the page server, so nothing else puts the live client on it.
   *   - The page server says so for every project's files (the app's route module, `watchSpaceFiles()`).
   * - While the channel isn't open (not yet, or in a frame, which joins none):
   *   read every `FILE_FALLBACK_POLL` seconds.
   *   It replaced a read every 2 seconds, whatever happened.
   * - Any open project file (epic `notebook` P3:  a notebook page's own watch, lifted here).
   * - The running app takes it as any edit (`LiveEdit`):  a notebook page draws again where it changed.
   * - Never a file with edits not saved, or one being saved:  ours wins until it's saved, as ever.
   * - Not in the static build, whose files nobody else changes.
   * - Returns what stops it.
   */
  watchOpenFile(): () => void {
    if (isStaticBuild) return () => undefined
    joinLiveChannel()
    // Spell restarting:  what AutoSave couldn't keep waits for it (`keepNow()`, epic `editor` T177)
    ServerRestarts.follow()
    const isOpenProjects = (path: string) =>
      !!editor.project && path.startsWith(`${SP.SpellUrls.SPACES}${editor.project.path}/`)
    return watchServerFiles(window, isOpenProjects, () => void editor.readOpenFile(), {
      every: FILE_FALLBACK_POLL * 1000,
      polls: () => !isLiveChannelOpen()
    })
  }

  /** Read the open file again, and reload it if someone else changed it:  see `watchOpenFile()`.  NEVER throws. */
  private async readOpenFile(): Promise<void> {
    const { file, project } = editor
    if (!file?.isLoaded || !project || file.isDirty || file.isSaving) return
    try {
      const params = { url: file.url, cache: "no-store" as const, defaultContents: file.contents }
      const text = await LoadableFile.fetch<string>(params)
      // still the file showing, and nothing typed meanwhile
      if (editor.file !== file || file.isDirty || file.isSaving || text === file.contents) return
      const { filePath } = new SP.SpellLocation(file.path)
      if (filePath) await editor.reloadFiles([filePath])
    } catch (error) {
      console.error(`couldn't read ${file.path} again:`, error)
    }
  }

  /**
   * Create `filePath` (with optional `contents`) in current `project` and show it:  File › New Spell File.
   * - No `filePath`:  asks for one, `Untitled` and `extension` to start;  a name typed without one gets `extension`.
   * - `extension`:  default `.spell`
   */
  async createFile(
    filePath?: string,
    contents?: string,
    { extension = SPELL_EXTENSION }: { extension?: string } = {}
  ): Promise<void> {
    editor.clearCompileAppSoon()
    try {
      filePath ||= await editor.prompt({
        message: appTexts.text("askNewFileName"),
        defaultValue: `${NEW_FILE_STEM}${extension}`
      })
      if (!filePath) return
      if (!HAS_EXTENSION.test(filePath)) filePath += extension
      const newFile = await new SPACES.ProjectFiles(editor.project!).create(filePath, contents)
      editor.showEditor(newFile.path)
      editor.showNotice(appTexts.text("fileCreated"))
    } catch (e) {
      editor.showError(e)
    }
  }
  /** File › New CSS File:  a style sheet in current `project`, empty, asking its name as New Spell File does. */
  async createCssFile(): Promise<void> {
    await editor.createFile(undefined, "", { extension: CSS_EXTENSION })
  }

  /** Duplicate current `file` to `newPath` and show it. */
  async duplicateFile(newPath?: string): Promise<void> {
    editor.clearCompileAppSoon()
    try {
      newPath ||= await editor.prompt({
        message: appTexts.text("askNewFileName"),
        defaultValue: SP.SpellProject.sourceNameOf(editor.file!.path)
      })
      if (!newPath) return
      const newFile = await new SPACES.ProjectFiles(editor.project!).duplicate(editor.file!.filePath!, newPath)
      editor.showEditor(newFile.path)
      editor.showNotice(appTexts.text("fileDuplicated"))
    } catch (e) {
      editor.showError(e)
    }
  }
  /** Rename current `file` to `newPath` and show it. */
  async renameFile(newPath?: string): Promise<void> {
    editor.clearCompileAppSoon()
    try {
      const { project, file } = editor
      if (!newPath) {
        const name = await editor.prompt({
          message: appTexts.text("askRenameFile"),
          defaultValue: SP.SpellProject.sourceNameOf(file!.path)
        })
        if (!name) return
        newPath = SP.SpellLocation.getFileLocation(project!.projectId, name).filePath!
        if (newPath === file!.filePath) return
      }
      const renamedFile = await new SPACES.ProjectFiles(project!).rename(file!.filePath!, newPath)
      editor.showEditor(renamedFile.path)
      editor.showNotice(appTexts.text("fileRenamed"))
    } catch (e) {
      editor.showError(e)
    }
  }
  /**
   * Move the file at `path` (a tab, dragged) to where the file at `toPath` is, among current `project`'s files:
   * dragged right, it goes after that file;  left, before it.  The new order is saved in its project file.
   * - Shows what went wrong;  NEVER throws.
   */
  async moveFile(path: string, toPath: string): Promise<void> {
    const project = editor.project
    if (!project || isStaticBuild || path === toPath) return
    try {
      const imports = [...project.imports]
      const from = imports.findIndex((each) => each.path === path)
      const to = imports.findIndex((each) => each.path === toPath)
      if (from < 0 || to < 0) return
      imports.splice(to, 0, ...imports.splice(from, 1))
      await new SPACES.ProjectFiles(project).reorder(imports.map(({ location }) => location.filePath!))
    } catch (e) {
      editor.showError(e)
    }
  }
  /** Delete current `file` (after asking), then show next import or `project`. */
  async deleteFile(): Promise<void> {
    editor.clearCompileAppSoon()
    try {
      const project = editor.project!
      const file = editor.file!
      // figure out what to select next out of `project.imports`
      const files = project.imports.map(({ file }) => file)
      const fileIndex = files.indexOf(file)
      const nextFile = files[fileIndex + (fileIndex === files.length - 1 ? -1 : 1)]
      // actually remove the file
      if (
        !(await editor.confirm({
          message: appTexts.text("confirmRemoveFile", { name: SP.SpellProject.sourceNameOf(file.path) })
        }))
      )
        return
      const removed = await new SPACES.ProjectFiles(project).delete(file.filePath!)
      if (removed) {
        // select the nextFile, or the project (which will select another file)
        editor.showEditor(nextFile?.path || project.path)
        editor.showNotice(appTexts.text("fileRemoved"))
      }
    } catch (e) {
      editor.showError(e)
    }
  }

  /**
   * Make a property editor PAGE for one of current `project`'s types, and show it (epic `property-editor` P6).
   * - e.g. `Card.editor.html`, for its type `Card`
   * - No `type`:  asks which (`choose()`), of the types its declarations list;  cancelled:  nothing happens.
   * - What it writes, and from what:  `PropertyEditorFiles` (`spell/app/app/ui/PropertyEditorFiles`).
   *   - the type's schema:  the running program's class when it runs this project, else its declarations
   *   - a name that's taken:  `Card2.editor.html`, never the page that's there
   * - Through a DYNAMIC `import()`:  `editor.ts` stays free of `spell-ui`.
   * - NEVER throws:  an error shows, e.g. a project never compiled has no types yet.
   */
  async createPropertyEditor(type?: string): Promise<void> {
    const { project } = editor
    if (!project) return
    // its group's words, for the errors:  `Example Solitaire has no types yet`
    const named = { ...appTexts.groupWords(editor.projectRoot), name: project.title }
    try {
      const { PropertyEditorFiles } = await import("spell/app/app/ui/PropertyEditorFiles")
      if (!type) {
        const types = await PropertyEditorFiles.typesOf(project)
        if (!types.length) throw new UIError(appTexts.text("noTypesYet", named))
        type = (await editor.choose({
          header: appTexts.text("propertyEditorHeader"),
          message: appTexts.text("propertyEditorMessage"),
          options: types,
          defaultValue: types[0],
          ok: appTexts.text("create")
        })) as string | undefined
        if (!type) return
      }
      const schema = await PropertyEditorFiles.schemaForType(project, type)
      if (!schema) throw new UIError(appTexts.text("noSuchType", { ...named, typeName: type }))
      await editor.createFile(PropertyEditorFiles.fileNameFor(project, type), PropertyEditorFiles.pageFor(schema))
    } catch (e) {
      editor.showError(e)
    }
  }

  ////////////////
  // ## Dialogs
  ////////////////

  /** Dev helper -- show a `confirm()` dialog and log the resolved answer. */
  async testDialog(): Promise<void> {
    const reply = await editor.confirm({ header: "Header", message: "Message?", ok: "Yep", cancel: "Nope" })
    console.warn("testDialog resolved with ", reply)
  }

  /**
   * Get the user's answer to some question:  a `<ui-modal>` (`spell/app/app/solid/modals`, on `spell-ui`).
   * - `props`, or just the `message` string, for the other defaults:
   *   - `message` (required):  message to show
   *   - `header` (optional):  header for the dialog;  default:  no header
   *   - `ok` (optional):  OK button text;  default `"OK"`
   *   - `cancel` (optional):  Cancel button text;  default `"Cancel"`
   * - What each resolves:
   *   - `alert()`:  always `undefined` (there's only an OK button)
   *   - `confirm()`:  `true` / `false` for the OK / Cancel buttons (Escape is Cancel)
   *   - `prompt()` / `promptForNumber()`:  the field's string value, or `undefined` if cancelled or empty
   */
  alert(props: string | Modals.AlertModalProps): Promise<undefined> {
    return dialogs().then((modals) => modals.alert(props))
  }

  /** See `alert()` above for shared `props` docs.  Resolves `true`/`false` for OK/Cancel button. */
  confirm(props: string | Modals.ConfirmModalProps): Promise<boolean> {
    return dialogs().then((modals) => modals.confirm(props))
  }

  /** See `alert()` above for shared `props` docs.  Resolves field's string value, or `undefined` if cancelled. */
  prompt(props: string | Modals.PromptModalProps): Promise<string | undefined> {
    return dialogs().then((modals) => modals.prompt(props))
  }

  /** Like `prompt()`, but numeric input -- defaults `type: "number"` and `step: 1`. */
  promptForNumber(props: string | Modals.PromptModalProps): Promise<string | undefined> {
    return dialogs().then((modals) => modals.promptForNumber(props))
  }

  /** Show a chooser modal.  Rejects instead of showing anything if `message`/`options` are missing. */
  choose(props?: Modals.ChooserModalProps): Promise<unknown> {
    if (!props?.message || !props.options) {
      console.warn("editor.choose(): must pass 'message' and 'options', got:", props)
      return Promise.reject(undefined)
    }
    return dialogs().then((modals) => modals.choose(props))
  }

  /**
   * Ask a question with a button per answer (`Modals.ChoicesModalProps`):
   * resolves the answer's `value`, `undefined` on Escape.
   */
  askWithChoices<Value extends string>(props: Modals.ChoicesModalProps<Value>): Promise<Value | undefined> {
    return dialogs().then((modals) => modals.askWithChoices(props))
  }

  ////////////////
  // ## InputEditor event handlers
  ////////////////

  /**
   * The code editor of our `<InputEditor>`, if one's mounted:  CodeMirror's, its view `.view`.
   * - NEVER spell state:  nothing should follow CodeMirror's internals -- see `inputEditorInstance`.
   * TODO: generalize this for multiple editors!
   */
  getInputEditor(): SpellCodeMirror | undefined {
    return inputEditorInstance
  }
  /**
   * Remember `inputEditor`, showing `editor.file`, in our `<InputEditor onMount />` event.
   * - SIDE EFFECT:  follows its scrolling into `selection`, till it unmounts;
   *   its caret comes through `onInputUpdate()`, which `<InputEditor>` hands it.
   * - The page's keys (save, revert, compile) are `<InputEditor>`'s to give it (`EDITOR_HOTKEYS`).
   */
  onInputDidMount(inputEditor: SpellCodeMirror): void {
    inputEditorInstance = inputEditor
    const scrolled = () => editor.onInputCursor("scroll")
    inputEditor.view.scrollDOM.addEventListener("scroll", scrolled, { passive: true })
    stopFollowingScroll = () => inputEditor.view.scrollDOM.removeEventListener("scroll", scrolled)
    editor.shownCodeEditor = inputEditor
  }
  /**
   * A change in the input editor:  its text, its caret, the file it shows.
   * - The caret moved:  remembered (`onInputCursor()`), and what's selected follows it, by `isCaretMovedToFollow()`.
   * - Typed or pasted here, not the side bar's edits through it:  the caret's line is followed once it's drawn (I87).
   */
  onInputUpdate(update: ViewUpdate): void {
    const inputEditor = inputEditorInstance
    if (!inputEditor || update.view !== inputEditor.view) return
    if (update.docChanged && update.view.hasFocus && update.transactions.some((each) => each.isUserEvent("input")))
      followWhenRun = true
    if (!update.selectionSet) return
    editor.onInputCursor("cursor")
    const move = caretMoveToFollow(update)
    // a click at once;  the keys once the caret rests, so the caret never waits on the Inspector (I69)
    if (move === "click") followNow(caretLine(update.view))
    else if (move === "keys") followOnceRested(inputEditor)
  }
  /** Forget `inputEditor` in our `<InputEditor onUnmount />` event. */
  onInputWillUnmount(inputEditor: SpellCodeMirror): void {
    if (inputEditorInstance === inputEditor) {
      stopFollowingScroll?.()
      stopFollowingScroll = undefined
      inputEditorInstance = undefined
      editor.shownCodeEditor = undefined
    }
  }

  /** Cursor, selection and scroll in `inputEditor`, kept by `onInputCursor()`. */
  @prop()
  accessor selection: UIT.EditorSelection | undefined

  /** The code editor showing `file`, once it's made:  `<FollowAlong>` reads it. */
  @prop()
  accessor shownCodeEditor: SpellCodeMirror | undefined

  /**
   * The place in the program in focus:  the line the code's cursor moved to, a line of compiled code clicked, or a part.
   * - The panes show it, each by itself, the one it came from excepted (`<FollowAlong>`, `<CodeOutputPane>`).
   * - A new object per click, so a second click on one line brings it back into view.
   */
  @prop()
  accessor followed: FollowedPlace | undefined

  /**
   * The code's cursor moved to line `lineNumber`, from 1, of the file showing:  the place in focus, if it's spell.
   * - `from`:
   *   - `"code"`:  the cursor moved
   *   - `"edit"`:  it rests there as an edit typed in the code is drawn (`followOnceDrawn()`)
   */
  followCodeLine(lineNumber: number, from: "code" | "edit" = "code"): void {
    const { file } = editor
    if (file instanceof SP.SpellFile) {
      editor.followed = { path: SP.SpellProject.sourceNameOf(file.path), line: lineNumber - 1, from }
    }
  }
  /** Track cursor/scroll position in `inputEditor` -- see `onInputCursor()` below. */
  onInputCursor = onInputCursor

  /**
   * Scroll `inputEditor` to `editor.file.initialSelection` and select it, if it's set and things are ready.
   * - `<InputEditor />` calls it once its editor is made,
   *   and again when the file, its `isLoaded` or its `initialSelection` change.
   * - Prefers each position's `offset` over its `line` / `ch`, which go stale as the text changes.
   * - SIDE EFFECT:  clears `initialSelection`, so we only do it once, and focuses `inputEditor`.
   */
  onInputEffect(): void {
    const { file } = editor
    const inputEditor = inputEditorInstance
    const { initialSelection } = file || {}
    if (!inputEditor || !file?.isLoaded || !initialSelection) return
    // still showing the last file:  the new one's state will do it once it's shown
    if (inputEditor.view.state.doc.toString() !== file.contents || inputEditor.file.path !== file.path) return
    delete file.initialSelection

    const { view } = inputEditor
    const { scroll, anchor, head, show } = initialSelection
    if (scroll) view.scrollDOM.scrollTop = scroll.current
    if (anchor && head) {
      inputEditor.selectRange(offsetIn(anchor), offsetIn(head), show)
    }
    if (!initialSelection.quiet) view.focus()

    /** Offset of `position` in the file shown:  by `offset` if it has one, else `line` / `ch`. */
    function offsetIn(position: UIT.EditorPosition): number {
      const { doc } = view.state
      if (position.offset !== undefined) return Math.max(0, Math.min(position.offset, doc.length))
      const line = doc.line(Math.max(1, Math.min(position.line + 1, doc.lines)))
      return line.from + Math.max(0, Math.min(position.ch, line.length))
    }
  }

  /**
   * `file` was edited in its code editor's state, and has taken the text -- see `FileStates`.
   * - Compiles `EDIT_COMPILE_DELAY` seconds after input settles, if it's in the project we're showing;
   *   Cmd / Ctrl+Enter compiles at once (`EDITOR_HOTKEYS`).
   * - The static build keeps the edit at once (`keepEdit()`).
   */
  onFileEdited(file: SP.AnySpellFile): void {
    // a spell file's typed text isn't in it yet:  the count moves when it is (`onFileTextTaken()`)
    if (!(file instanceof SP.SpellFile)) editor.edits++
    editor.keepEdit(file)
    // by path:  cheap, and the same however the project was reached
    if (file.project.path === editor.project?.path) editor.compileAppSoon(EDIT_COMPILE_DELAY)
  }

  /**
   * `file`'s typed text reached its `contents`, once the typing paused or something read it (`FileStates`):
   * what follows `edits` reads it now (epic `solid-2-final` P9).
   */
  onFileTextTaken(_file: SP.SpellFile): void {
    editor.edits++
  }

  /**
   * Show the file at `path`, selecting `selection`, e.g. "go to definition" in another file.
   * - Selects it straight away, THEN updates the URL, whose route finds the file already showing.
   */
  async showFileAt(path: string, selection?: UIT.EditorSelection): Promise<void> {
    await editor.selectPath(path, selection)
    navigate(editor.editingUrlFor(new SP.SpellLocation(path)))
    editor.onInputEffect()
  }

  /**
   * Show the file at `path` where it was last left, for following along:  the keyboard's focus stays where it is.
   * - throws as `showFileAt()` does
   */
  showFileQuietly(path: string): Promise<void> {
    return editor.showFileAt(path, { ...editor.lastSelectionForFile(path), quiet: true })
  }

  /**
   * The user edited the file's text to `value` somewhere with no file state:
   *   `<InputEditor>`'s fallback editor.
   * - The normal editor's edits go through `FileStates` instead -- see `onFileEdited()`.
   */
  onInputChanged(value: string): void {
    if (editor.file) editor.takeText(editor.file, value)
  }

  /** `file`'s text is now `value`, with no code editor in the way:  re-parsed, marked unsaved, and compiled soon. */
  private takeText(file: SP.AnySpellFile, value: string): void {
    file.isDirty = true
    if (file instanceof SP.SpellFile) void file.project.updateText(file, value)
    else {
      file.contents = value
      file.project.updatedContentsFor(file)
    }
    editor.edits++
    editor.keepEdit(file)
    // auto-compile 2 seconds after input settles
    editor.compileAppSoon(2)
  }

  /**
   * Make `edits` to `file`'s text, from the side bar or a notebook:  see `SourceEdits`.
   * - The code editor loaded:  through it, so its cursor and its own undo stay right.
   * - Not loaded:  straight into the file, which owns its text.  Run needs no code editor.
   * - Either way the unsaved dot, the re-parse and the compile follow.
   */
  applySourceEdits(file: SP.AnySpellFile, edits: Parameters<typeof SourceEdits.applied>[1]): void {
    editor.filesEditedFromSideBar.add(file)
    if (editor.codeEditorEdits?.(file, edits)) return
    editor.takeText(file, SourceEdits.applied(file.contents ?? "", edits))
  }

  /**
   * Type `edits` into `file`, as keys typed in the code editor are:
   * a notebook page's example typed in (epic `notebook` P3, Q5).
   * - Through the file's code editor state when it has one, joining the run of typing there,
   *   so ⌘Z in the code undoes the run as one, as ever.
   * - Else straight into the file (`takeText()`).
   * - Then the running app takes it `delay` seconds after the typing stops (`compileAppSoon()`):
   *   it draws again only what changed (`LiveEdit`).
   * - Kept or saved as any edit is:  AutoSave, ⌘S, never for a locked page (`isLocked()`).
   */
  typeInto(file: SP.AnySpellFile, edits: Parameters<typeof SourceEdits.applied>[1], delay: number): void {
    if (!editor.codeEditorEdits?.(file, edits, "typing")) {
      editor.takeText(file, SourceEdits.applied(file.contents ?? "", edits))
    }
    editor.compileAppSoon(delay)
  }

  /**
   * Puts edits through the code editor, once it's loaded:  false for a file it has no state of.  See `LazyCodeMirror`.
   * - `way`:  a step of its own (the default), or `typing`, joining the run before it (`FileStates.applyEdits()`).
   */
  codeEditorEdits:
    | ((file: SP.AnySpellFile, edits: Parameters<typeof SourceEdits.applied>[1], way?: EditWay) => boolean)
    | undefined = undefined

  /**
   * Compiles a project off the page's thread:  the language worker's compile (`LanguageClient.compile()`, epic
   * `solid-2-final` P18), from the first compile on, so the page needs no grammar to run a project (P20, I59).
   * - Set by `index.tsx` as the editor starts;  `undefined` where the page compiles it itself (the static build).
   * - Its answer `undefined`:  a project the worker can't load, which the page compiles, its grammar loaded then.
   */
  compileElsewhere: ((project: SP.SpellProject) => Promise<SP.CompiledEntry | undefined>) | undefined = undefined

  /**
   * The old forms written in a file, asked of the language worker's parse once the code editor's loaded
   * (`FileStates.oldForms()`, epic `solid-2-final` T36);  `undefined` where it can't say.  See `oldFormsIn()`.
   */
  oldFormsElsewhere: ((file: SP.SpellFile) => Promise<OldFormsFound | undefined>) | undefined = undefined

  /**
   * Asks the code's language service `method` about a file, once the code editor's loaded:  the language worker where it
   * parses the file, else the page's own (`FileStates.ask()`, epic `solid-2-final` T36).
   * - `undefined` when the file's text changed as it asked.
   * - See `LazyCodeMirror`.
   */
  askLanguage:
    | (<M extends LSP.LanguageMethod>(
        file: SP.SpellFile,
        method: M,
        params: Omit<LSP.LanguageParams<M>, "textDocument">
      ) => Promise<LSP.LanguageAnswer<M> | undefined>)
    | undefined = undefined

  /**
   * What's undone outside the code:  the side bar's changes and a notebook's -- see `EditorHistory`.
   * - Forgotten when another project opens:  its steps are about that project's files.
   */
  readonly history = new EditorHistory({
    applyEdits: (file, edits) => editor.applySourceEdits(file as SP.AnySpellFile, edits),
    onGone: (title) => editor.showNotice(appTexts.text("undoTextGone", { step: title })),
    titleFor: (action, title) =>
      title ? appTexts.text(action === "undo" ? "undoStep" : "redoStep", { step: title }) : appTexts.text(action)
  })

  ////////////////
  // ## Upgrading old Spell
  ////////////////

  /**
   * The project `<UpgradeNotice>` offers to upgrade, while it shows:  one written for an older Spell (epic `language`
   * P68).  See `offerUpgrade()`.
   */
  @prop()
  accessor upgradeOffered: SP.SpellProject | undefined

  /**
   * Offer to upgrade `project`, just parsed, if it's written for an older Spell and holds old forms
   * (`SP.OldForms`, epic `language` P68):
   * - Upgrade old Spell when a project opens on (Code Editor Settings…):  upgrade it now, then say what changed.
   * - Off:  `<UpgradeNotice>`, ONCE per project, remembered in the browser (`UPGRADE_OFFERED_PREF`),
   *   closed or not.
   * - Looks once per project a page load, after its first parse:  `compileApp()` and `compileBehind()` call it.
   * - Not Spell's own projects (`@spell/...`), upgraded with Spell itself;  never in the static build, which can't
   *   write a project's file.
   * - NEVER throws:  an upgrade that fails shows its error.
   */
  async offerUpgrade(project: SP.SpellProject): Promise<void> {
    if (upgradeLooked.has(project.path) || project.compiledFrom === "cache") return
    upgradeLooked.add(project.path)
    if (isStaticBuild || project.path.startsWith(SPELLS_OWN_PROJECTS)) return
    if (!SP.OldForms.isOlderSpell(project.contents?.spellVersion)) return
    if (!(await editor.hasOldForms(project))) return
    if (editorPrefs.get(UPGRADE_ON_OPEN_PREF) === true) return editor.upgradeProject(project)
    const offered = editorPrefs.get<Record<string, true>>(UPGRADE_OFFERED_PREF) ?? {}
    if (offered[project.path]) return
    editorPrefs.set(UPGRADE_OFFERED_PREF, { ...offered, [project.path]: true })
    editor.upgradeOffered = project
  }

  /**
   * "Upgrade":  rewrite every old form in `project`'s files the new way, save them, then say in its project file that
   * it matches today's Spell, and say what changed (epic `language` P68).
   * - The same rewrite as `spell upgrade` and the language server's "Upgrade this file" (`SP.OldForms.uses()`'s edits),
   *   asked of the language worker's parse where it parses the file (`oldFormsIn()`).
   * - Each file through the code editor when it's loaded, one undo step in each, else straight into the file;
   *   then saved, as Save does:  your draft, where the project keeps them.
   * - NEVER throws:  a failure shows its error.
   */
  async upgradeProject(project = editor.upgradeOffered): Promise<void> {
    editor.upgradeOffered = undefined
    if (!project) return
    try {
      let count = 0
      const changed: SP.SpellFile[] = []
      for (const file of project.spellFiles) {
        if (editor.isLocked(file)) continue
        const found = await editor.oldFormsIn(file)
        if (!found.count) continue
        const { text } = found
        const edits = found.edits.map(({ start, end, newText }) => ({
          range: { start: SourceEdits.positionAt(text, start), end: SourceEdits.positionAt(text, end) },
          newText
        }))
        if (!editor.codeEditorEdits?.(file, edits)) editor.takeText(file, SourceEdits.applied(text, edits))
        changed.push(file)
        count += found.count
      }
      await editor.saveFiles(changed)
      await editor.refreshDrafts()
      await new SPACES.SpellProjectRoot(new SP.SpellLocation(project.path).projectRoot!).saveSpellVersion(project)
      const version = SP.OldForms.shortVersion(SP.SPELL_VERSION)
      editor.showNotice(appTexts.text(count === 1 ? "upgradedOne" : "upgraded", { count, version }))
    } catch (error) {
      editor.showError(error)
    }
  }

  /** Is any of `project`'s files written with an old form of Spell (`oldFormsIn()`)? */
  async hasOldForms(project: SP.SpellProject): Promise<boolean> {
    for (const file of project.spellFiles) if ((await editor.oldFormsIn(file)).count) return true
    return false
  }

  /**
   * The old forms of Spell written in `file`, with the text they're found in:  asked of the language worker's parse
   * where it parses the file (`oldFormsElsewhere`), else read off the page's own (epic `solid-2-final` T36).
   */
  async oldFormsIn(file: SP.SpellFile): Promise<OldFormsFound> {
    const elsewhere = await editor.oldFormsElsewhere?.(file)
    if (elsewhere) return elsewhere
    const uses = SP.OldForms.uses(file)
    return { text: file.parseText, count: uses.length, edits: uses.flatMap((use) => use.edits) }
  }

  /** Close `<UpgradeNotice>` without upgrading:  it doesn't show again for its project. */
  dismissUpgrade(): void {
    editor.upgradeOffered = undefined
  }

  ////////////////
  // ## UI
  ////////////////

  /** Text of the notice banner, if one's showing. */
  @prop({ type: "text" })
  accessor notice: string | undefined
  /** Show the notice banner, with `notice` as its text. */
  showNotice(notice: string): void {
    console.info("showNotice:", notice)
    editor.notice = notice
  }
  /** Clear `notice` banner. */
  hideNotice(): void {
    editor.notice = undefined
  }

  /** Error shown in the error banner, if any. */
  @prop()
  accessor error: Error | undefined
  /** Show an error to the user. */
  showError(error: unknown): void {
    console.dir(error)
    editor.error = error instanceof Error ? error : new UIError(String(error))
  }
  /** Clear `error` banner. */
  hideError(): void {
    editor.error = undefined
  }
}

/** The runtime programs run on, once loaded -- NOT spell state:  nothing follows it.  See `loadRuntime()`. */
let appRuntime: SpellRuntime | undefined

/** What the editor asks the running site:  `SiteBase`, which it never imports. */
type RunningSite = {
  pageFor(address: string): { entry: RunningSitePage } | undefined
  allPages(): RunningSitePage[]
}

/** A page of the running site, as its site file lists it (the core's `SitePageEntry`). */
export type RunningSitePage = {
  /** Its name in the site file:  `Systems`. */
  name: string
  /** Its page's class:  `System`. */
  page: string
  /** Its address:  `/hardware/systems`, `/films/:film`. */
  address: string
  /** The values its address fills:  `["film"]`. */
  params?: string[]
}
/** Loading `appRuntime`, once asked for. */
let loadingRuntime: Promise<SpellRuntime> | undefined
/** Where the running app draws -- NOT spell state either.  See `editor.setAppRoot()`. */
let appRoot: HTMLElement | undefined
/**
 * The project picked last (`selectPath()`), on its way in while it loads -- NOT spell state.
 * - Until it's `editor.project`, the project still shown is leaving:  it doesn't run again (`executeCompiledApp()`).
 */
let comingProject: SP.SpellProject | undefined

/**
 * May `project` run, and draw, now?  Only while a page shows the app (an `<AppRoot>` handed over its place),
 * and no other project is on its way in (`comingProject`).
 * - Home has no `<AppRoot>`:  a compile that ends after leaving for it would draw the app over it (I254).
 */
function isShowingApp(project: SP.SpellProject): boolean {
  return !!appRoot && (!comingProject || comingProject === project)
}

/** Take down the app `core.mountApp()` drew in `element`, if any:  it leaves its unmounting there, as `spellRoot`. */
function unmountAppIn(element: HTMLElement | undefined): void {
  ;(element as (HTMLElement & { spellRoot?: { unmount(): void } }) | undefined)?.spellRoot?.unmount()
}
/** Scope explorer on the in-page language service, once CodeMirror's loaded -- NOT spell state.  See `editor.setScopeExplorer()`. */
let scopeExplorer: LSP.ScopeExplorer | undefined
/**
 * Seconds after typing stops before the running app recompiles:  2 (Owen, 2026-11-13, epic `editor` I58).
 * - It was 10 from 2026-10-29 ("change refresh page to 10 seconds"), while an edit still redrew the whole page;
 *   since Edit Without Redraw only what changed draws again, and 10 felt like a 20-second lag while typing.
 * - Cmd / Ctrl+Enter compiles at once.
 */
const EDIT_COMPILE_DELAY = 2

/**
 * How often the open file is read for a change from outside, seconds, while the live channel isn't open:
 * see `editor.watchOpenFile()`.
 */
const FILE_FALLBACK_POLL = 30

/** The preference that remembers AutoSave. */
const AUTO_SAVE_PREF = "autoSave"

/** The name a new project starts with, in the dialog that asks for it. */
const NEW_PROJECT_NAME = "untitled"

/** The name a new file starts with, in the dialog that asks for it. */
/** A new file's name, before its extension, as New Spell File and New CSS File suggest it. */
const NEW_FILE_STEM = "Untitled"
/** A Spell file's extension. */
const SPELL_EXTENSION = ".spell"
/** A style sheet's extension. */
const CSS_EXTENSION = ".css"
/** A file name with an extension:  `Card.spell`, `Button/Card.css`. */
const HAS_EXTENSION = /\.[^./]+$/
editorPrefs.declare(AUTO_SAVE_PREF, { type: "choice", default: true })

/** How long typing pauses before AutoSave keeps an edit (`keepEdit()`), in milliseconds. */
const KEEP_DELAY_MS = 2000

/**
 * The last projects shown, kept whole:  their parse, their compile and the parse's scope (epic `solid-2-final` P10).
 * - An older one keeps its files' text, edits and all, and drops the rest (`forgetParseOf()`):
 *   a project's parse is tens of MB, and an hour of visiting projects held every one.
 * - Going back to one parses it again;  the compile cache runs it at once, as on a reload (`compileApp()`).
 * - Three:  this one, and the two you'd go back and forth between.
 */
const keptWhole = new MostRecent<SP.SpellProject>(3, { onDropped: (project) => forgetParseOf(project) })

/**
 * `project` drops its parse, its compile and its scope, keeping its files' text:  it's no longer among `keptWhole`.
 * - Not the project shown, nor one a project kept whole imports as source:  its files parse into that one's.
 * - What's typed and still waiting goes into its files first (`takeWaitingText()`).
 * - NEVER throws:  it's only memory.
 */
function forgetParseOf(project: SP.SpellProject): void {
  if (project === editor.project) return
  const isSourceOfKept = keptWhole.items.some((kept) =>
    kept.projectImports.some((it) => it.source && it.projectId === project.projectId)
  )
  if (isSourceOfKept) return
  try {
    project.takeWaitingText()
    project.incremental = undefined
    project.compiledFrom = undefined
    project.resetCompiled()
    for (const file of project.files) if (file instanceof SP.SpellFile) file.resetCompiled()
    // the Type Explorer's details of it read its parse too
    scopeExplorer?.forget(project)
  } catch (error) {
    console.error(`couldn't forget the parse of ${project.path}`, error)
  }
}

/** The projects `leaveProject()` is deciding about now, by path. */
const leavingProjects = new Set<string>()

/** What `askAboutExample()` asks:  keep your draft as your own app, throw it away, or (`@spell`) update the example. */
type ExampleChoice = "mine" | "discard" | "update"

/** Each file's edit waiting for typing to pause, before AutoSave keeps it. */
const waitingKeeps = new Map<SP.AnySpellFile, ReturnType<typeof setTimeout>>()

// leaving the page keeps what's still waiting
if (typeof window !== "undefined") window.addEventListener("pagehide", () => editor.keepWaitingEdits())

/**
 * Preview's address for Run's `url`:  `/run/<project>/films?order=-name` => `/preview/<project>/films?order=-name`
 * (epic `spell-main` P3;  the server sends `preview.html` for it, `editorPageFor()`).
 */
export function previewUrlFor(url: string): string {
  return url.replace(/^\/run\//, "/preview/")
}

/** Where each file started, for Revert Changes in the public preview (`discardChanges()`). */
const startingPoints = new StartingPoints()

/**
 * The preference that remembers which projects `<UpgradeNotice>` has offered to upgrade, by path:
 * once each (`editor.offerUpgrade()`).
 */
const UPGRADE_OFFERED_PREF = "upgradeOffered"
editorPrefs.declare(UPGRADE_OFFERED_PREF, { type: "object", default: {} })
/** Where Spell's own projects are, the built-in groups:  `offerUpgrade()` leaves them alone. */
const SPELLS_OWN_PROJECTS = "@spell/"
/** Projects `offerUpgrade()` has looked at since the page loaded, by path:  it looks once each, after its first parse. */
const upgradeLooked = new Set<string>()

/** The preference that remembers a visitor has been told where their work is kept:  `editor.showKept()`. */
const KEPT_NOTE_PREF = "toldKeptInBrowser"
/** Projects imported compiled that `refreshScopes()` has parsed:  once each. */
const parsedImports = new WeakSet<SP.SpellProject>()

/**
 * `core` of the runtime programs run on -- `undefined` until it's loaded, see `editor.loadRuntime()`.
 * - NOT an import of `spell/parser/core`:  the app MUST NOT load one of its own, see `spellRuntime.ts`.
 * - A function, NOT a getter on `editor`:  callers outside the editor read it too.
 * - Reads `editor.runtimeLoaded`, so a reader calling it re-runs once it's loaded.
 */
export function runtimeCore(): SpellRuntime["core"] | undefined {
  return editor.runtimeLoaded ? appRuntime?.core : undefined
}

/** Console programs print to -- where the editor says what it's compiling, too.  See `runtimeCore()`. */
export function runtimeConsole(): SpellConsole | undefined {
  return runtimeCore()?.console
}

/**
 * The scope the console's lines are read in (`editor.runInConsole()`):  one per parse of the project, so a line's
 * declarations stay known to the lines after it, while the project's scope is the same.
 * - A new parse of the project starts a new one:  its types may have changed.
 */
function consoleScopeFor(project: SP.SpellProject | undefined): P.Scope {
  const key = project?.scope ?? NO_PROJECT
  let scope = consoleScopes.get(key)
  if (!scope) consoleScopes.set(key, (scope = SP.lineScope(project)))
  return scope
}

/** The console's line scopes, by the project scope they're inside:  see `consoleScopeFor()`. */
const consoleScopes = new WeakMap<object, P.Scope>()
/** The key of the console's line scope with no project open. */
const NO_PROJECT = {}

/** Code editor of our `<InputEditor>`, if one's mounted -- NOT spell state, see `editor.getInputEditor()`. */
let inputEditorInstance: SpellCodeMirror | undefined
/** Stops following the input editor's scrolling:  `onInputDidMount()`. */
let stopFollowingScroll: (() => void) | undefined

/**
 * How long the code's cursor rests on a line, moved by the keys, before what's selected follows it, in milliseconds.
 * - A run of arrow presses, or a held key, is one follow, on the line it stops on (epic `editor` I69):
 *   each follow draws the Inspector's card again, which took ~190ms a line, and the caret waited for it.
 */
const CURSOR_REST_MS = 120

/** The follow waiting for the cursor to rest:  `followOnceRested()`. */
let restingFollow: CancelablePromise<void> | undefined

/** Follow line `lineNumber`, from 1, of the code at once:  a click.  A follow still waiting on the keys is dropped. */
function followNow(lineNumber: number): void {
  restingFollow?.cancel()
  editor.followCodeLine(lineNumber)
}

/** The line of `view`'s caret, from 1. */
function caretLine(view: SpellCodeMirror["view"]): number {
  const { state } = view
  return state.doc.lineAt(state.selection.main.head).number
}

/**
 * Follow `inputEditor`'s cursor once it has rested `CURSOR_REST_MS` on its line:  the keys moved it.
 * - Nothing follows if the text changed meanwhile (typing never moves the selection), the editor went,
 *   or a range is selected now.
 */
function followOnceRested(inputEditor: SpellCodeMirror): void {
  restingFollow?.cancel()
  const { doc } = inputEditor.view.state
  restingFollow = after(CURSOR_REST_MS / 1000, () => {
    const { state } = inputEditor.view
    if (inputEditorInstance !== inputEditor || !state.selection.main.empty) return
    if (state.doc !== doc) return
    editor.followCodeLine(caretLine(inputEditor.view))
  })
  restingFollow.catch(() => {})
}

/** An edit typed or pasted in the code is waiting for the running app to take it:  `followOnceDrawn()`. */
let followWhenRun = false

/**
 * The running app has taken the code's edits:  once it's drawn them, what's selected follows the cursor's line, once
 * (epic `editor` I87;  Owen:  "after redraw, cursor was the row for one of the actions, but the action wasn't selected").
 * - Only for an edit typed or pasted in the code (`followWhenRun`):  the side bar's and the palette's select their own.
 * - A line that draws nothing leaves what's selected as it was (`from: "edit"`):  typing never lets go of it.
 * - Still typing (the next compile waiting), a range selected, or the code gone:  the next run's drawing follows instead.
 * - Two frames on:  the app's parts are walked a frame after it draws, and what was selected is selected again
 *   (`Inspector.restoreSelection()`), so this comes after it.
 */
function followOnceDrawn(): void {
  if (!followWhenRun) return
  followWhenRun = false
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const view = inputEditorInstance?.view
      if (editor.compileAppSoonTimer) followWhenRun = true
      else if (view?.state.selection.main.empty) editor.followCodeLine(caretLine(view), "edit")
    })
  )
}

/** The `editor` singleton. */
export const editor = new EditorStore({})
// DEBUG:  `editor` at the devtools console
setDebugGlobal({ editor })

////////////////
// ## Supporting types
////////////////

/**
 * Any of the file classes `editor.file` can hold, plus an ad-hoc `initialSelection`:
 * `editor.selectPath()` stashes it there, to tell `<InputEditor>` where to restore the cursor.
 */
/**
 * Which project one of the editor's project actions is about (`duplicateApp()`, `renameApp()` ...):
 * the open one, unless it names another, e.g. a home page card's (`editor.actionOn()`, epic `mockup` T47).
 */
export type ProjectAction = {
  /** the project;  none:  the open one */
  project?: SP.SpellProject
}

export type EditorFile = SP.AnySpellFile & { initialSelection?: UIT.EditorSelection }

/**
 * Which of the editor page's two ways a file opens in (`editor.showEditor()`, `editingUrlFor()`):
 * - `"same"`:  the one showing, Edit or Design
 * - `"edit"`, `"design"`:  that one
 */
export type EditingPage = "same" | "edit" | "design"

////////////////
// ## Overloaded helpers (`arguments.length`-sensitive, so plain `function`s rather than arrows)
////////////////

/** Get/save last viewed `projectPath` for `projectRootPath`:  the editor's pref `spellEditor:<projectRootPath>`. */
function lastProjectForRoot(projectRootPath: string): string | undefined
function lastProjectForRoot(projectRootPath: string, projectPath: string): string
function lastProjectForRoot(projectRootPath: string, projectPath?: string): string | undefined {
  if (arguments.length === 1) return editorPrefs.get<string>(projectRootPath)
  return editorPrefs.set(projectRootPath, projectPath)
}

/** Get/save last viewed full `filePath` for `projectPath`:  the editor's pref `spellEditor:<projectPath>`. */
function lastFileForProject(projectPath: string): string | undefined
function lastFileForProject(projectPath: string, filePath: string): string
function lastFileForProject(projectPath: string, filePath?: string): string | undefined {
  if (arguments.length === 1) return editorPrefs.get<string>(projectPath)
  return editorPrefs.set(projectPath, filePath)
}

/** Get/save last `selection` for `filePath`:  the editor's pref `spellEditor:<filePath>`. */
function lastSelectionForFile(filePath: string): UIT.EditorSelection | undefined
function lastSelectionForFile(filePath: string, selection: UIT.EditorSelection): UIT.EditorSelection
function lastSelectionForFile(filePath: string, selection?: UIT.EditorSelection): UIT.EditorSelection | undefined {
  if (arguments.length === 1) return editorPrefs.get<UIT.EditorSelection>(filePath)
  return editorPrefs.set(filePath, selection)
}

/** The place in the program in focus -- see `editor.followed`. */
export type FollowedPlace = {
  /** Its file, by its name in the project, as a source map says it, e.g. `Card.spell` */
  path: string
  /** Its line, from 0 */
  line: number
  /** Its column, from 0, when it's a part's written place:  the code's caret goes there (epic `editor` I158) */
  column?: number
  /**
   * Where the click was:  that one needn't follow itself.
   * - `edit`:  the code's cursor, where it rests once an edit typed there is drawn (`followOnceDrawn()`)
   */
  from: "code" | "edit" | "output" | "parts"
}

/**
 * `inputEditor`'s cursor moved (`event` `"cursor"`) or it scrolled (`"scroll"`):  remember where, in `selection`.
 * - SIDE EFFECT:  saves it as the file's pref too, for `selectPath()` to restore.
 */
/**
 * Should what's selected follow the code's caret to its line (epic `editor` I51, taking back J43's clicks only)?
 * - `click`:  a click, always, so a second click on one line brings it back into view.
 * - `keys`:  the arrow keys, Page Down, Cmd+End ...:  only to another line.
 * - NEVER while typing (the text changed), nor for the caret moved by code (the caret snapping into a body,
 *   the place in focus putting it on its tag):  their transactions say no user event.
 * - Never with a range selected.
 */
function caretMoveToFollow(update: ViewUpdate): "click" | "keys" | undefined {
  if (!update.state.selection.main.empty || update.docChanged) return undefined
  if (update.transactions.some((each) => each.isUserEvent("select.pointer"))) return "click"
  if (!update.transactions.some((each) => each.isUserEvent("select"))) return undefined
  const { doc } = update.state
  const before = doc.lineAt(update.startState.selection.main.head).number
  return before !== doc.lineAt(update.state.selection.main.head).number ? "keys" : undefined
}

/**
 * `inputEditor`'s caret moved (`event` `"cursor"`) or it scrolled (`"scroll"`):  remember where, in `selection`.
 * - SIDE EFFECT:  saves it as the file's pref too, for `selectPath()` to restore.
 */
function onInputCursor(event: UIT.EditorScrollInfo["event"]): void {
  const { file } = editor
  const inputEditor = inputEditorInstance
  if (!inputEditor || inputEditor.file.path !== file?.path) return
  const { view } = inputEditor
  const { scrollDOM, state } = view

  const { direction, current: oldCurrent } = editor.selection?.scroll || {}
  // allocate this way to make console debugging easier
  const scroll: UIT.EditorScrollInfo = { event, direction, percent: 0, max: 0, current: 0, total: 0, visible: 0 }
  scroll.current = Math.floor(scrollDOM.scrollTop)
  scroll.total = Math.floor(scrollDOM.scrollHeight)
  scroll.visible = scrollDOM.clientHeight
  scroll.max = scroll.total - scroll.visible
  scroll.percent = parseFloat((scroll.current / scroll.max).toPrecision(4))
  // update "direction" if we can
  if (typeof oldCurrent === "number" && oldCurrent !== scroll.current) {
    scroll.direction = oldCurrent < scroll.current ? "down" : "up"
  }

  const { anchor, head } = state.selection.main
  editor.selection = { scroll, anchor: editorPosition(anchor), head: editorPosition(head) }
  // store selection as file `pref`, we'll reload it in `selectPath()` above.
  editor.lastSelectionForFile(file.path, editor.selection)

  /** `UIT.EditorPosition` for the offset `pos`. */
  function editorPosition(pos: number): UIT.EditorPosition {
    const line = state.doc.lineAt(pos)
    return { line: line.number - 1, ch: pos - line.from, top: Math.floor(view.lineBlockAt(pos).top), offset: pos }
  }
}

/**
 * The app's dialogs (`spell/app/app/solid/modals`), loaded on first use.
 * - Dynamic:  they bring Solid and `spell-ui`, which `editor.ts` -- imported by nearly everything -- shouldn't.
 */
/** A version's time for people, in the page's language:  `2026-11-03-091502` => `Nov 3, 2026, 9:15:02 AM`. */
function versionTime(at: string): string {
  const [year, month, day, time = "", again] = at.split("-")
  const date = new Date(+year!, +month! - 1, +day!, +time.slice(0, 2), +time.slice(2, 4), +time.slice(4, 6))
  if (Number.isNaN(date.getTime())) return at
  const shown = date.toLocaleString(document.documentElement.lang || undefined, {
    dateStyle: "medium",
    timeStyle: "medium"
  })
  return again ? `${shown} (${again})` : shown
}

function dialogs() {
  return import("spell/app/app/solid/modals")
}

////////////////
// ## Running helpers
////////////////

/**
 * URL of the runtime programs run on -- also their `@spell/core`, so it MUST be the one `loadRuntime()` imports.
 * - dev:  vite serves its source, `runner/spellRuntime.ts`, beside this file, wherever vite serves this file from
 *   (outside the app's Vite root, `app/`)
 * - a build:  its own entry, at a FIXED name -- see `vite.config.ts`
 * - NOTE: NOT `new URL(..., import.meta.url)`:  vite takes that for an asset to bundle, and inlines it.
 */
/** The copy of the runtime the tests run on (`editor.runTests()`), loaded the first time they run. */
let testsCopy: Promise<{ runtime: SpellRuntime; coreUrl: string }> | undefined
/** The query that makes the tests' copy in dev (`runtimeCopyInDev()`). */
const TESTS_COPY = "?tests-copy"

export function runtimeUrl(): string {
  if (import.meta.env.DEV)
    return `${import.meta.url.slice(0, import.meta.url.lastIndexOf("/") + 1)}runner/spellRuntime.ts`
  return new URL(`${import.meta.env.BASE_URL}spell-runtime.js`, location.href).href
}

/**
 * Compiled javascript of project `projectId`, which the program imports -- fetched afresh, from the server:
 * its `<Project>.spell.js`, at `/spaces/<project>/<Project>.spell.js` (`SP.SpellUrls`).
 */
async function fetchCompiled(projectId: string): Promise<string> {
  const kept = compiledImports.get(projectId)
  if (kept) return kept
  const { projectName } = new SP.SpellLocation(projectId)
  const url = SP.SpellUrls.fileUrl(SP.SpellLocation.join(projectId, `${projectName}${SP.COMPILED_JS_SUFFIX}`))
  const text = $fetch<string>({ url, cache: "no-cache" })
  compiledImports.set(projectId, text)
  // a failure isn't kept:  the next run asks again
  text.catch(() => compiledImports.delete(projectId))
  return text
}

/**
 * Each imported project's compiled javascript, as `fetchCompiled()` last fetched it, by project id:
 * a pause in typing re-runs the program without asking the server for imports that can't have changed
 * (epic `solid-2-final` P9).
 * - Forgotten when this editor compiles or saves that project (`forgetCompiled()`),
 *   and all of it when the page comes back into focus:  another window or tab may have changed one.
 */
const compiledImports = new Map<string, Promise<string>>()

/** Forget `fetchCompiled()`'s copy of project `projectId`:  it's been compiled again. */
function forgetCompiled(projectId: string): void {
  compiledImports.delete(projectId)
}

globalThis.window?.addEventListener("focus", () => compiledImports.clear())

/**
 * Javascript of the code file a program imports as `module`, for `call native` (epic `from-console` P10):
 * `@spell/native/owen@spell/clipboard/clipboard.ts` => `/spaces/owen@spell/clipboard/clipboard.ts?as=javascript`
 * (`SP.SpellUrls.codeFileUrl()`), which the page server answers with its types taken out.
 * - Fetched afresh each run, so an edit to it shows on the next.
 */
async function fetchCodeFile(module: string): Promise<string> {
  return $fetch<string>({ url: SP.SpellUrls.codeFileUrl(module), cache: "no-cache" })
}

/**
 * Load the component pack a program draws with, `module` (`@spell/pack/...`), onto the editor's
 * page:  its script beside its project's compiled output (`SP.SpellUrls.packUrl()`), or, from Spell's own dev server,
 * its source.  Once per page.
 * - `PagePacks.load()`, as the editor's page puts it on `SpellUI` (`PagePacks.share()`, in `index.tsx`):  imported
 *   here, it would define `<ui-components>` wherever the editor's code loads (a test in node).
 * - rejects on a page without it
 */
function loadPackOf(module: string): Promise<unknown> {
  const page = (globalThis as { SpellUI?: { loadPack?: (module: string, url: string) => Promise<unknown> } }).SpellUI
  if (!page?.loadPack) return Promise.reject(new Error(`no way to load the component pack ${module} on this page`))
  return page.loadPack(module, SP.SpellUrls.packUrl(module))
}

/**
 * How a compile was asked for -- see `editor.compileApp()`:
 * - `"on purpose"`:  Cmd-Enter, Restart, a menu;  saves the built files and prints the program
 * - `"as typing pauses"`:  `compileAppSoon()`;  neither
 */
export type CompileWay = "on purpose" | "as typing pauses"

/**
 * A step of the editor opening a project, in order (`editor.opening`):
 * - `opening`:  picked, its project file loading
 * - `reading`:  its files loading
 * - `checking`:  compiling, in the language worker
 * - `starting`:  compiled, the program starting
 */
export type OpeningStepName = "opening" | "reading" | "checking" | "starting"

/** How far the editor's got opening a project:  `editor.opening`. */
export type OpeningStep = {
  /** How far. */
  step: OpeningStepName
  /** The project, by its address, e.g. `@spell/examples/Solitaire`. */
  projectId: string
  /** Its name, as the loading screen says it, e.g. `Solitaire`. */
  projectName: string
}
