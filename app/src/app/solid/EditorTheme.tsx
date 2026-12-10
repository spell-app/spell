import { isServer, type JSX } from "@solidjs/web"

import { createEffect, createSignal } from "solid-js"

import { SPACES } from "spell/app/spaces"
import { editor } from "spell/app/app/editor"
import { appTexts } from "spell/app/app/ui/AppTexts"
import { isStaticBuild } from "spell/app/app/static/staticBuild"
import { PageViews } from "spell/app/app/pages/pageViews"
import { uiReady } from "./loadUI"
import { memoOf } from "./memoOf"
// Import directly:  static and DOM-only, so the bench's address needs none of Spell UI's lazy chunk
import { BenchAddress } from "spell/ui/components/ui-theme-editor/BenchAddress"

import "./EditorTheme.css"

/****************
 * ### `EditorTheme`
 * The editor app's theme:  one of Spell's themes and light / dark, picked from its menu bar.
 * - The same set, the same menu and the SAME choice as every other place (epic `debut` P17, P21):
 *   - the remembering and applying:  Spell UI's `ThemePreference`, kept in the person's space
 *     (`@spell/owen@/__prefs/spell-site.json5`), which the editor's dev server reaches through its `/api`;
 *     a theme picked on an epic page or Spell UI's pages shows here too, at once, and the other way round
 *   - the read-only public build, with no page server:  kept in the browser (`isStaticBuild`)
 *   - the menu:  `<ui-theme-menu>` (`<ThemeMenu>`, below)
 * - Glass until the person picks another (`ThemePreference`'s default, epic `debut` Q39).
 * - Every theme dresses the editor's chrome (`EditorTheme.css`):
 *   a top bar joined to the window, panels with gaps and rounded corners under it,
 *   from the theme's own bar and panel tokens (`--ui-bar-*`, `--ui-panel-*`, epic `debut` J89).
 *   - The theme chosen is marked by its own name:  `<html data-spell-theme="glass">`.
 *   - What's the editor's alone is keyed on that name:
 *     Glass and Fruity share the glass chrome, Merlot's panels meet edge to edge, Spell's bar has no fill or line.
 * - A theme made with Spell UI's theme editor and saved by name is one of My themes (`SavedTheme`, epic `debut`
 *   P25):  picked in the menu like any theme, its base worn, then its sheet.
 * - The open project's own themes (`<name>.theme.json5` beside its site) are offered
 *   first in the menu, under the project's title, once its site has worn one (`offerProjectThemes()`, I36):
 *   picked like any theme, kept as `project:<name>`;  another project open, they're offered no more.
 *   - The chrome is keyed on the theme of Spell's it builds on (a project's `harbor`:  `matrix`).
 * - The code's colours are the theme's own (epic `debut` P22):  the code editor reads them off the page,
 *   light or dark, its `--ui-code-<role>` colours (`CodeRules`), and follows each change by itself.
 * - Loads lazily, as `loadUI()` does:  Spell UI's half is its own chunk, off the app's first paint.
 * - The editor app's only:  NEVER from `<spell-viewer>` / `<spell-editor>`, which live on other people's pages.
 ****************/
export class EditorTheme {
  /** The theme chosen, its title for people (`Fruity`, one of My themes' own name), once known (reactive). */
  static get chosenTitle(): string {
    return chosenTitle()
  }

  /**
   * The site the theme bench is on:  the page server, while developing (`SPELL_PAGE_SERVER`, set by the dev server);
   * `undefined` in a build, which has none.
   */
  static get benchSite(): string | undefined {
    return import.meta.env.DEV && import.meta.env.SPELL_PAGE_SERVER
      ? String(import.meta.env.SPELL_PAGE_SERVER)
      : undefined
  }

  /**
   * Open Spell UI's theme bench in a new window, in the theme chosen, its app page alone:
   * the project menu's Theme Bench, as the theme menu's own Theme bench row opened it.
   * - No bench (`benchSite`):  nothing.
   */
  static openBench(): void {
    const site = EditorTheme.benchSite
    if (!site) return
    window.open(BenchAddress.benchOn(site, { theme: chosenTheme, page: BENCH_PAGE }), "_blank", "noopener")
  }

  /**
   * Apply the remembered theme:  light / dark at once, the theme once its sheet loads.
   * - Call once, from the editor's entry.
   * - SIDE EFFECTS:
   *   - keeps `<html data-spell-theme>` in step with the theme chosen
   *   - follows the OS's light / dark, and other tabs' switches, from then on
   * - NEVER throws:  a failure leaves Spell UI's own look, and says so on the console.
   */
  static async restore(): Promise<void> {
    if (isServer) return
    try {
      await uiReady
      const { ThemePreference } = await import("spell/ui/components/ui-theme-menu/ThemePreference")
      // its own store:  the editor's theme isn't the docs pages' (epic `epic-engine` I204)
      ThemePreference.keepIn(isStaticBuild ? "browser" : "space", EDITOR_THEME_STORE)
      EditorTheme.markSafari()
      EditorTheme.follow(ThemePreference.chosen.theme)
      ThemePreference.subscribe((chosen) => EditorTheme.follow(chosen.theme))
      await ThemePreference.restore()
      // framed by Spell UI's theme editor, while developing:  wear its theme, scheme and sheet, open the full view;
      // never remembered, so the editor's own choice stays (and a window on this address keeps its scheme)
      if (import.meta.env.DEV && window.parent !== window) {
        const { PageBridge } = await import("spell/ui/components/ui-theme-editor/PageBridge")
        PageBridge.listen({
          theme: (name) => EditorTheme.wearForPreview(name),
          scheme: (scheme) =>
            scheme === "system" ? ThemePreference.applyScheme(scheme) : PageBridge.pinScheme(document, scheme),
          fullMonty: () => EditorTheme.showFullView()
        })
      }
    } catch (error) {
      console.error("EditorTheme.restore():  couldn't apply the editor's theme", error)
    }
  }

  /**
   * Mark `<html data-spell-safari>` in Safari, where the panels' glass has no blur (`EditorTheme.css`):
   * Safari 26 leaves a panel's blurred glass as it was, a bright violet wash over the code, after the window, a pane or
   * the app beside it changes (epic `editor` I49).
   * - Redrawing it after a resize (a stylesheet added and taken away) fixed only the resize:
   *   a hover or the app's own fonts arriving brought it back.
   * - Kept on purpose (2026-12-10):  only a real Safari shows the wash, never headless WebKit, so no reshaping can be
   *   checked here.  Headless screenshots paint the page afresh, while real Safari reuses what it painted before.
   *   - What it sees looks like the theme's LIGHT wallpaper (Fruity's top-left blob, `#c8b6ff`), blurred and
   *     saturated, under dark glass:
   *     likely the page as painted before the editor's scheme switched, kept under the glass.
   *   - Changing the glass's own filter didn't clear it;  restyling the page did:  so it's what lies under the
   *     glass that's stale, not the glass.
   * - To try the blur in a real Safari, in its console:
   *   `document.documentElement.removeAttribute("data-spell-safari")`
   *   (epic `editor` I49's manual test).
   * - Safari's own name in its user agent, not Chrome's or Edge's, which say "Safari" too.
   */
  private static markSafari(): void {
    const agent = navigator.userAgent
    const isSafari = /Safari\//.test(agent) && !/Chrome|Chromium|CriOS|Edg|OPR/.test(agent)
    document.documentElement.toggleAttribute("data-spell-safari", isSafari)
  }

  /**
   * Offer the open project's own themes in the theme menu, first:  those read from
   * `projectFolder` so far (`SiteThemes.readIn()`), as its site starts and wears one (`RunSite.themeTokens()`).
   * - Only while that project is the one open:  `<ThemeMenu>` takes them back when another opens.
   * - NEVER throws:  a failure is said on the console.
   */
  static async offerProjectThemes(projectFolder: string): Promise<void> {
    try {
      const project = editor.project
      if (!project || SPACES_FOLDER + encodeURI(project.projectId) !== projectFolder) return
      const [{ ThemePreference }, { SiteThemes }, { ThemeNames }] = await Promise.all([
        import("spell/ui/components/ui-theme-menu/ThemePreference"),
        import("spell/app/app/runner/SiteThemes"),
        import("spell/ui/components/components.types")
      ])
      const themes = SiteThemes.readIn(projectFolder).map(({ name, file, title, base }) => ({
        name,
        title: title ?? ThemeNames.titleOf(file ?? name),
        ...(base && { base })
      }))
      offeredFor = project.path
      await ThemePreference.offer(themes.length ? { title: project.title, themes } : undefined)
    } catch (error) {
      console.error("EditorTheme.offerProjectThemes():  couldn't offer the project's themes", error)
    }
  }

  /**
   * The project open is no longer the one whose themes are offered:  offer none (`<ThemeMenu>`, as the project changes).
   */
  static async forgetProjectThemes(projectPath: string | undefined): Promise<void> {
    if (offeredFor === undefined || offeredFor === projectPath) return
    offeredFor = undefined
    const { ThemePreference } = await import("spell/ui/components/ui-theme-menu/ThemePreference")
    await ThemePreference.offer(undefined)
  }

  /**
   * Wear theme `name`, previewed by Spell UI's theme editor:
   * marked on `<html>` as a chosen one is, but never remembered (`ThemePreference.wear()`).
   * - NEVER throws:  `PageBridge.listen()` catches and logs.
   */
  static async wearForPreview(name: string): Promise<void> {
    const { ThemePreference } = await import("spell/ui/components/ui-theme-menu/ThemePreference")
    document.documentElement.dataset.spellTheme = name
    await ThemePreference.wear(name)
  }

  /**
   * The editor's full view, as the theme editor previews it (`<ui-theme-editor>`, epic `debut` P24):
   * Edit with its Program panel, the Inspector with every card, and a part selected:
   * a card, if the app draws one, else its first thing.
   * - What's selected already stays.
   * - Waits up to 3s for the app to draw something to select;  nothing by then, nothing's selected.
   * - NEVER throws:  `PageBridge.listen()` catches and logs.
   */
  static async showFullView(): Promise<void> {
    const [{ EditorMode, ProgramPanelShown }, { Inspector }] = await Promise.all([
      import("./EditorMode"),
      import("./Inspector")
    ])
    EditorMode.show("edit")
    ProgramPanelShown.set(true)
    Inspector.open()
    if (Inspector.selected) return
    for (let tries = 0; tries < PICK_TRIES; tries++) {
      const area = Inspector.area
      const things = (area ? Inspector.partsIn(area) : [])
        .map((row) => Inspector.partFor(row.element))
        .filter((part) => part && part.value !== part.element)
      const card = things.find((part) => CARD.test(part!.value.constructor.name)) ?? things[0]
      if (card) {
        Inspector.select(card.element)
        Inspector.stopInspecting()
        return
      }
      await new Promise((resolve) => setTimeout(resolve, PICK_WAIT_MS))
    }
  }

  /**
   * Theme `theme` is chosen:  mark `<html>` with its name, which the editor's chrome is keyed on;
   * one of My themes (`mine:<id>`), the theme it builds on;  one of the project's (`project:<name>`), the theme of
   * Spell's it builds on, or while it isn't offered, the default the page wears.
   * - My themes themselves are worn by `ThemePreference` (epic `debut` P25).
   */
  private static follow(theme: string | undefined): void {
    chosenTheme = theme
    void Promise.all([
      import("spell/ui/components/ui-theme-editor/SavedTheme"),
      import("spell/ui/components/components.types"),
      import("spell/ui/components/ui-theme-menu/ThemePreference")
    ])
      .then(([{ SavedTheme }, { ThemeNames }, { ThemePreference }]) => {
        const mine = SavedTheme.picked(theme)
        const isProjects = theme?.startsWith(PROJECT_PREFIX)
        const offered = ThemePreference.offeredTheme(theme)
        const shown = isProjects
          ? offered
            ? (offered.base ?? ThemePreference.defaultTheme)
            : ThemePreference.defaultTheme
          : (mine?.choices.base ?? theme)
        if (shown) document.documentElement.dataset.spellTheme = shown
        else delete document.documentElement.dataset.spellTheme
        const projectTitle = isProjects
          ? (offered?.title ?? ThemeNames.titleOf(theme!.slice(PROJECT_PREFIX.length)))
          : undefined
        setChosenTitle(mine?.name ?? projectTitle ?? (theme ? ThemeNames.titleOf(theme) : ""))
      })
      .catch((error: unknown) => console.error("EditorTheme:  couldn't mark the theme", error))
  }
}

/****************
 * ### `<ThemeMenu>`
 * The editor's theme menu, in a menu bar:  a palette button opening Light | Dark | Auto and every theme.
 * - The palette:  `<ui-theme-menu>`, defined with every other Spell UI tag (`loadUI()`);
 *   until then it waits, as any `<ui-*>` does.
 *   - Until epic `debut` P17 (T34) the editor defined it itself, and drew it only then:
 *     it was a docs-only widget, which `spell-ui`'s barrel didn't carry.
 * - Picking applies at once, and the editor remembers it (`EditorTheme`).
 * - At its foot, the menu's Theme bench (on the page server, in development:  `SPELL_PAGE_SERVER`, set by the dev
 *   server;  none when built), then "Edit theme...":  the theme editor's page (`<ThemeEditorPage>`, epic `debut` P6).
 ****************/
export function ThemeMenu(): JSX.Element {
  // another project open:  the last one's themes are offered no more
  createEffect(
    () => editor.project?.path,
    (path) => void EditorTheme.forgetProjectThemes(path)
  )
  return (
    <ui-item class="ThemeMenu">
      <ui-theme-menu size="small" bench={import.meta.env.DEV ? String(import.meta.env.SPELL_PAGE_SERVER) : "none"}>
        <button
          type="button"
          slot="end"
          class="EditThemeEntry"
          onClick={() => editor.showThemeEditor()}
          ref={(element: Element) => PageViews.theme.ahead(element)}
        >
          <ui-icon name="paint brush" />
          {appTexts.text("editTheme")}
        </button>
      </ui-theme-menu>
    </ui-item>
  )
}

/****************
 * ### `<AppMark>`
 * Spell's hat and name, first in an app bar:  a link to the landing page (the home page's bar, an app bar's `mark`).
 * - The editor's top bar has Spell's menu there instead, with the same look (`<SpellBarMenu>`).
 * - SIDE EFFECT:  names the browser's tab for the project shown (`<AppMarkLabel>`).
 ****************/
export function AppMark(): JSX.Element {
  return (
    <ui-item class="AppMark">
      <a link="" href="/">
        <AppMarkLabel />
      </a>
    </ui-item>
  )
}

/****************
 * ### `<AppMarkLabel>`
 * Spell's hat and name, as `<AppMark>` and the editor's Spell menu (`<SpellBarMenu>`) draw them.
 * - The hat alone, in the theme's primary colour:  the favicon's hat without its dark square
 *   (`/static/favicon/hat.svg`, drawn as a mask, `EditorTheme.css`).
 * - On a phone, the hat alone (`.AppName` read, not shown:  `chrome.css`).
 * - The Spell UI site's:  "Spell Notebooks" (Owen, 2026-10-27).
 * - SIDE EFFECT:  names the browser's tab for the project shown:  `Button • Spell Notebook`, `Solitaire`, the project alone.
 ****************/
export function AppMarkLabel(): JSX.Element {
  const shown = followTabTitle()
  return (
    <span class="AppMarkLabel">
      <span class="hat" />
      <span class="AppName">{appTexts.text(shown().isNotebook ? "notebooksAppName" : "appName")}</span>
    </span>
  )
}

/**
 * Name the browser's tab for the project shown, while the calling component is up:
 * `Button • Spell Notebook`, `Solitaire`, the project alone;  plain "Spell" with none.
 * - Returns what it read:  the project's title, and whether it's the Spell UI site, Spell's notebooks.
 * - Call in a component body:  `<AppMarkLabel>`'s, the editor's project menu's (`<ProjectBarMenu>`).
 */
export function followTabTitle(): () => { title: string | undefined; isNotebook: boolean } {
  const shown = memoOf(() => ({
    title: editor.project?.title,
    isNotebook: editor.project?.path === SPACES.SPELL_UI_SITE_PROJECT
  }))
  createEffect(shown, ({ title, isNotebook }) => {
    const key = isNotebook ? "notebookTabTitle" : "tabTitle"
    document.title = title ? appTexts.text(key, { project: title }) : appTexts.text("appName")
  })
  return shown
}

/** The chosen theme's title (`EditorTheme.chosenTitle`). */
const [chosenTitle, setChosenTitle] = createSignal("")

/**
 * The chosen theme's name, as `ThemePreference` keeps it (`glass`, one of My themes' `mine:<id>`), once known:
 * what the theme bench opens in.  Not reactive:  read on a click.
 */
let chosenTheme: string | undefined

/** The path of the project whose themes the menu offers (`EditorTheme.offerProjectThemes()`);  `undefined`:  none. */
let offeredFor: string | undefined

/** Where a project's folder is served:  `/spaces/<project id>`, as the running site's `core.projectFolder`. */
const SPACES_FOLDER = "/spaces/"

/** The prefix of a project's theme as it's chosen (`OFFERED_PREFIX`;  data, so it's here too). */
const PROJECT_PREFIX = "project:"

/** The theme bench's page the editor opens it on:  the app's. */
const BENCH_PAGE = "app"

/** How many times `showFullView()` looks for a part to select, while the app draws. */
const PICK_TRIES = 30

/** How long it waits between looks, ms:  3s in all. */
const PICK_WAIT_MS = 100

/** A drawn thing's class that's a card:  the full view selects one first. */
const CARD = /card/i

/** The space's store the editor keeps its theme in:  apart from the docs pages' (`spell-site`). */
const EDITOR_THEME_STORE = "spell-app"
