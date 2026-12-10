import { createSignal, Show } from "solid-js"
import { render } from "@solidjs/web"

// Import directly, NOT through the `spell/server` barrel, which is the server's node code
import { joinLiveChannel } from "spell/server/liveClient"

// Import parser bits
import "spell/parser/parser"
import { editor } from "spell/app/app/editor"
import { AppTexts } from "spell/app/app/ui/AppTexts"
import { PageLoading } from "spell/app/app/solid/PageLoading"
import { NotebookDocs } from "spell/app/app/solid/notebook/NotebookDocs"
import {
  BackToSite,
  EditorTheme,
  ErrorNotice,
  LocalPerson,
  NamePage,
  Notice,
  RestartNeeded,
  ServerRestarting,
  UpgradeNotice,
  addAppIconsPageWide
} from "spell/app/app/solid"
import { Routes } from "spell/app/app/pages/routes"
import { isStaticBuild } from "spell/app/app/static/staticBuild"
import { staticFiles } from "spell/app/app/static/StaticFiles"
import { ServerCompileStore } from "spell/app/app/ServerCompileStore"
import type { EditorLanguage } from "spell/app/app/ui/codemirror/editorLanguage"
import { reloadOutOfSight } from "spell/app/app/reloadOutOfSight"
import { stepsOnLoadingScreen } from "spell/app/app/solid/loadingSteps"

// Solid follows trackers:  BEFORE anything renders
import "spell/app/app/solid/trackersOnSolid"
// Solid's Performance panel tracks beside Spell's own, in a dev build (epic `solid-2-final` P41)
import "spell/app/app/solid/solidTracks"
// the page's own copy of spell's grammar loads on first use (a Spell Console line ...):  the worker holds the
// editor's (epic `solid-2-final` P20)
import "spell/parser/spell/grammarOnFirstUse"
import { PagePacks } from "spell/app/app/components/PagePacks"
import { PackHotSwap } from "spell/ui/hot"

// The static build (the public preview) reads its files from the build and keeps edits in the browser;
// every other build has debug globals for hacking in the browser's console (`debug.ts`).
if (isStaticBuild) staticFiles.install()
else void import("./debug").catch((error) => console.error("debug globals:", error))

// A project that hasn't changed since it last compiled isn't compiled again:  its output is in the page server's
// compile cache (epic `language` P27).  Not in the static build, which has no page server.
if (!isStaticBuild) ServerCompileStore.install()

// A project's compile is the language worker's, from the first, in Run too:  the page downloads no grammar to compile it
// (epic `solid-2-final` P20, I59).  The worker starts on the first compile;  CodeMirror's editors ask the same one.
// Not in the static build, which has no server for the worker to load projects from.
if (!isStaticBuild && typeof Worker !== "undefined") {
  let language: Promise<EditorLanguage> | undefined
  editor.compileElsewhere = async (project) => {
    language ??= import("spell/app/app/ui/codemirror/editorLanguage").then(({ editorLanguage }) => editorLanguage())
    return (await language).client.compile(project)
  }
}

// The editor speaks the page's language:  the browser's, when `index.html` names none.
// BEFORE anything draws, so `<ui-root>` loads Spell UI's words in it too.
AppTexts.namePageLanguage()

// `?editor`, which an old reload in Run asked its server with (epic `editor` I364), off the address:  every `/run/`
// address is the editor now (epic `spell-main` P3).  BEFORE the router reads the address.
dropOldEditorQuery()
// A program's component packs (`<ui-components source>` in a page or its layout), in the editor's Run as on the run
// page:  `SpellUI.registerPack()`, and the modules a pack shares with the page, all of Spell UI loaded only once a
// pack registers
PagePacks.share(() => import("spell/ui"))
// a rebuilt pack swaps into the open page, only its changed families re-rendered, no reload (a project's own
// elements saved:  the page server rebuilds its pack):  before any pack defines its tags
PackHotSwap.install()

// The dev server gone while the tab's out of sight:  reload once it's back, out of sight, not when the person returns.
reloadOutOfSight(import.meta.hot)

// Programs run on the runtime `editor` loads -- start loading it now.
// - It registers the `UI` / `SUI` tags spell JSX draws with, NOT the editor's `spell/app/app/solid`.
// - NEVER import `spell/parser/core` here:  see `spellRuntime.ts`.
void editor.loadRuntime()

// The editor's icon names are Fomantic's, page-wide too:  its dialogs open on `<body>`, outside `index.html`'s `<ui-root>`.
void addAppIconsPageWide()

// A program run here may draw Spell UI's docs elements (the Spell UI site's API tables, its search):  each loads on sight.
NotebookDocs.onSight()

// The editor's look:  the theme and light / dark picked last, Fruity at first (`EditorTheme`).
void EditorTheme.restore()

// Who's at this machine, before anything draws:  their own projects' group, and their org's, follow it (epic `repo-split` P27).
// Nobody named yet, on this machine:  the name page comes first, and the editor once they've said.
const local = isStaticBuild ? undefined : await LocalPerson.load()
const [isNamed, setIsNamed] = createSignal(!LocalPerson.asks(local))

/**
 * Draw the app, in Solid, into `#app-root` (inside `index.html`'s `<ui-root icons="fomantic">`).
 * - `<NamePage>` first, while nobody at this machine is named (`LocalPerson.asks()`).
 * - `<Routes>` picks `<ProjectChooser>` / `<SpellEditor>` (in Edit, Debug or Run) by URL.
 * - `<Notice>` / `<ErrorNotice>` show `editor.notice` / `editor.error` over every page;
 *   `<UpgradeNotice>`, a project written for an older Spell (`editor.upgradeOffered`);
 *   `<ServerRestarting>`, while Spell restarts after an update (epic `editor` T177).
 * - Dialogs need no root:  each `editor.alert()` / `choose()` ... opens its own `<ui-modal>`.
 * - A running program draws with the page's Solid, in its own root on `<AppRoot>`'s element:
 *   see `editor.setAppRoot()`.
 */
render(
  () => (
    <>
      <Show when={isNamed()} fallback={<NamePage local={local!} onNamed={() => setIsNamed(true)} />}>
        <Routes />
      </Show>
      <Notice />
      <UpgradeNotice />
      <RestartNeeded />
      <Show when={!isStaticBuild}>
        <ServerRestarting />
      </Show>
      <BackToSite />
      <ErrorNotice />
    </>
  ),
  document.getElementById("app-root")!
)

// The hero over the page goes once what holds it is ready:  the bar and the code, on the editor's pages.
PageLoading.start()

// The hero says each step of opening a project, and stays until it runs (epic `editor` P45, T176):
// the editor's own, and a build on the page server it waits on, told over its live channel;
// the static build has no live channel, so only the editor's own
stepsOnLoadingScreen({ opening: () => editor.opening, waitsOn: (projectId) => editor.waitsOnBuildOf(projectId) })
if (!isStaticBuild) joinLiveChannel()

/**
 * Take `?editor` off the address, the site's own query and hash kept:  a link or bookmark from when a reload in Run
 * asked for the editor with it (epic `editor` I364).  Nothing asks for it now:  `/run/` is always the editor.
 * - SIDE EFFECT:  `history.replaceState()`, only when it's there.
 */
function dropOldEditorQuery(): void {
  const url = new URL(location.href)
  if (!url.searchParams.has("editor")) return
  url.searchParams.delete("editor")
  history.replaceState(history.state, "", url.pathname + url.search + url.hash)
}
