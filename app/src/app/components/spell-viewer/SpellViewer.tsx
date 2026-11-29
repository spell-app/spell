import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"

import type { SiteHead, SitePageEntry } from "spell/parser/core/core.types"

import { E } from "spell/element"
import { UI } from "spell/ui/core"
import { UIRoot, type RootVocabulary } from "spell/ui/components/ui-root"
// Import directly:  spell's project groups alone (for `@spell/examples/...`), without spaces' or spell's barrels
import "spell/app/spaces/models/projectGroups"
// Import directly, NOT through the `spell/app/app/runner` barrel, which would pull in `runCompiled()`, and so `core`.
import { SPELL_COMPILED_EVENT, type SpellCompiled } from "spell/app/app/runner/runner.types"
import { adoptShadowStyles } from "spell/app/app/runner/shadowStyles"
import { appTexts } from "spell/app/app/ui/AppTexts"
import { RunSiteHost } from "spell/app/app/run/RunSiteHost"
import {
  SpellAppRunner,
  PUSHED_FOR,
  editorCompiled,
  isEditor,
  pushedKey,
  pushedSource,
  type SpellAppControls,
  type SpellAppSource
} from "spell/app/app/runner/SpellAppRunner"
import { spellViewerVocabulary } from "./SpellViewer.en"
import { COMPILED_JS, DECLARATIONS_JSON, SCOPES_JS, WORDS_JS, editorUrlFor, projectSource } from "./projectSource"

import "./SpellViewer.css"

// Every Solid computation follows trackers.
import "spell/app/app/solid/trackersOnSolid"

/****************
 * ### `DOMSpellViewerElement`
 * The DOM element of `<spell-viewer>`:  it adds the app's script API, `run(compiled)` and `restart()`.
 * - Its attributes are properties too (`app.project = ...`).
 *   `pushed`, the code pushed to it last, is a property only.
 * - `run()` works before the element joins the page:
 *   it runs the code once it does, and keeps it across leaving and rejoining the page.
 * - Above the component:  its `elementSetup` reads this class while the component is defined.
 ****************/
export class DOMSpellViewerElement extends E.DOMElement {
  /**
   * What `pushed` was pushed for:  our `project`, `src`, `scopes`, `name` and `editor` then (`pushedKey()`).
   * - Pushed code counts only while they're the same.
   */
  pushedFor?: string

  /**
   * Run `compiled`, what an editor compiled, instead of what our attributes say, until one of `PUSHED_FOR` changes.
   * - Its imports and sources are its project's, from the spell server, as for `project`.
   * - Ignores `compiled` if it's what we ran last:
   *   we may hear of one compile twice, from our `editor` AND from an editor whose `app` names us.
   *   A `SpellCompiled` is a NEW object per compile.
   */
  run(compiled: SpellCompiled): void {
    if (compiled === this.pushed && this.pushedFor === pushedKey(this)) return
    this.pushedFor = pushedKey(this)
    this.pushed = compiled
  }

  /** Run the program again, afresh:  code pushed to us, if any. */
  restart() {
    ;(this.component as SpellViewer | undefined)?.restart()
  }

  ////////////////
  // ## Drawn on the server
  //
  // A site written out, or streamed by the page server, comes with the viewer drawn already (`SiteOnServer`):
  // a declarative shadow root, painted before any script (epic `solid-2-final` P36, on P16's server-drawn roots).
  // - The viewer is the one element there that starts over it:  the program inside draws later than the viewer does
  //   (its code fetched, its places read), so the server's drawing stays showing until the program has drawn,
  //   and the viewer's own drawing waits under it, unseen (`takeServerDrawing()`).
  // - Then the server's drawing goes, in one step:  nothing flashes, nothing moves.
  ////////////////

  /**
   * Leave the server's drawing showing while ours draws, unseen, under it;  take it away once the program has drawn
   * (`whenProgramDrawn()`), or after `DRAWN_OVER_MS` whatever happens.
   * - Returns it, as `DOMElement.takeServerDrawing()` does:  its sheets go when ours are in, as for any element.
   */
  takeServerDrawing(): ReturnType<E.DOMElement["takeServerDrawing"]> {
    const drawing = this.serverDrawing
    if (!drawing || drawing.isTaken) return undefined
    drawing.isTaken = true
    const root = this.renderRoot
    for (const node of drawing.nodes) if (node instanceof Element) node.setAttribute(SERVER_DRAWN, "")
    const cover = document.createElement("style")
    cover.textContent = DRAWN_OVER_CSS
    root.append(cover)
    this.setAttribute(DRAWING_OVER, "")
    const done = () => {
      for (const node of drawing.nodes) node.remove()
      cover.remove()
      this.removeAttribute(DRAWING_OVER)
    }
    void whenProgramDrawn(root)
      .catch((error: unknown) => console.error("<spell-viewer>:  the program didn't draw over the server's", error))
      .finally(done)
    return drawing
  }

  /**
   * The site we run, when we're given a `base`:  its pages, and what the page shown says of itself (`SiteHead`);
   * `undefined` with no `base`.
   * - What a site written out page by page reads in its headless page (`SiteOnServer`, epic `solid-2-final` P36).
   */
  get site(): { pages: SitePageEntry[]; head?: SiteHead } | undefined {
    const host = (this.component as SpellViewer | undefined)?.siteHostShown
    return host && { pages: host.pages, head: host.head }
  }
}

/** The mark on the nodes the server drew, while ours draws under them. */
const SERVER_DRAWN = "data-spell-server-drawn"

/** The mark on the viewer while its own drawing waits under the server's. */
const DRAWING_OVER = "data-spell-drawing-over"

/** Our own drawing, unseen and out of the way, while the server's shows (`takeServerDrawing()`). */
const DRAWN_OVER_CSS = `:host([${DRAWING_OVER}]) > :not([${SERVER_DRAWN}], link, style) {
  position: absolute !important; inset: 0 auto auto 0; width: 100%; visibility: hidden; pointer-events: none;
}`

/** The most the server's drawing shows while ours draws:  then ours, however far it got. */
const DRAWN_OVER_MS = 10_000

/**
 * Resolves once the program has drawn in `root`, in OUR drawing, not the server's:  its app's box holds an element,
 * and nothing in it has changed for a moment;  after `DRAWN_OVER_MS` at most.
 */
function whenProgramDrawn(root: ShadowRoot): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now()
    let last = start
    // oxlint-disable-next-line spell-ui/no-mutation-observer -- only while the server's drawing shows, a few seconds
    const observer = new MutationObserver(() => (last = performance.now()))
    observer.observe(root, { childList: true, subtree: true, attributes: true })
    const ours = () =>
      [...root.children].some((child) => !child.hasAttribute(SERVER_DRAWN) && child.querySelector(".SpellAppApp *"))
    const look = () => {
      const now = performance.now()
      if (now - start > DRAWN_OVER_MS || (ours() && now - last > QUIET_MS)) {
        observer.disconnect()
        return resolve()
      }
      void E.after(LOOK_EVERY, look)
    }
    look()
  })
}

/** How long our drawing is still before it takes over from the server's. */
const QUIET_MS = 150

/** How often it looks whether our drawing has, in seconds. */
const LOOK_EVERY = 0.05

/** The vocabulary's properties, typed:  `pushed` as what it holds. */
export interface DOMSpellViewerElement extends Omit<E.AttributeValues<typeof spellViewerVocabulary>, "pushed"> {
  pushed: SpellCompiled | undefined
}

/****************
 * ### `vocabulary`
 * `<spell-viewer>`'s whole vocabulary:  a root's names (`<ui-root>`'s), then its own (`SpellViewer.en.ts`).
 * - Where both name an attribute, its own wins (`display`, `icons`, `width`, `height`, `assets`).
 * - Its own slots only:  it shows no children, it draws its app.
 * - Above the component:  its `@E.proto static vocabulary` reads it while the class is built.
 ****************/
const ROOT_VOCABULARY: RootVocabulary = UIRoot.describe()
const OWN_ATTRIBUTES = new Set<string>(spellViewerVocabulary.attributes.map(({ name }) => name))
const vocabulary = {
  ...spellViewerVocabulary,
  attributes: [
    ...ROOT_VOCABULARY.attributes.filter(({ name }) => !OWN_ATTRIBUTES.has(name)),
    ...spellViewerVocabulary.attributes
  ],
  events: [...ROOT_VOCABULARY.events, ...spellViewerVocabulary.events],
  parts: [...ROOT_VOCABULARY.parts, ...spellViewerVocabulary.parts],
  states: [...ROOT_VOCABULARY.states, ...spellViewerVocabulary.states],
  texts: [...ROOT_VOCABULARY.texts, ...spellViewerVocabulary.texts]
} satisfies E.ComponentVocabulary

/****************
 * ### `SpellViewer`
 * The component behind `<spell-viewer>`:
 * runs a compiled spell project in any page, in its own shadow root, with no editor.
 * It works out WHAT to run, and draws `<SpellAppRunner>` to run it.
 * - What to run, one of (see the vocabulary, `SpellViewer.en.ts`):
 *   - `project="@spell/examples/Solitaire"`, a project's address:  from the spell server's `/api`
 *   - `src="apps/Solitaire.spell.js"`:  from anywhere, what goes with it beside it
 *   - `editor="#ed"`:  what that `<spell-editor>` compiles (`SPELL_COMPILED_EVENT`), and what it compiled already
 *   - `run(compiled)`:  code pushed to us, e.g. by an editor whose `app` names us
 * - Code pushed (by `run()` or `editor`) wins over `project` / `src`,
 *   until `project`, `src`, `scopes`, `name` or `editor` changes (`pushedKey()`).
 * - Each runs on its own copy of the spell runtime (`spell-runtime.js` beside its script),
 *   so many can run on a page at once.
 * - A `project`'s code files (`call native`), the javascript its server makes of them (`SpellUrls.codeFileUrl()`).
 * - A `project`'s app, or code an editor pushed for one, keeps its remembered props from run to run,
 *   under the project's address (`runCompiled()`);  a `src` app remembers nothing.
 * - A ROOT (`UIRoot`), as `<ui-root>` is, so a page needs nothing around it:
 *   - the Spell UI widgets the runner draws load the first time each appears (`contentRoots`:  in its shadow root)
 *   - so does a spell tag inside it:
 *     `<spell-editor>` from `spell-editor.js`, beside its own script (`ownTagLoader()`);
 *     a page with only `<spell-viewer>`s never downloads the editor
 *   - its `icons` default to `fomantic`:  the runner's icon names are Fomantic's.
 *     The page's own `ui-*` keep theirs
 *   - inside another root (a docs page, the editor demo), it's a nested root:  the outer one waits for it
 * - The PROGRAM draws with Solid too (Solid's own `h()`, from `@spell/core`), the page's one Solid;
 *   `spell-app.css` is adopted into the shadow root (`adoptShadowStyles()`).
 * - A site it runs follows the page's address under `base` (`RunSiteHost`, as the run page's does):  how the page server shows the Spell UI
 *   site at `/components/ui/` (epic `editor` P43).
 * - `width` / `height` set our inline style, so page CSS works too.
 * - Leaving the page stops the app and lets go of its runtime, a microtask later:  a move in one go keeps it.
 * - SEE:  its page in App UI's guide, `/components/app/spell-viewer`.
 ****************/
export class SpellViewer extends UIRoot<typeof vocabulary> {
  @E.proto static vocabulary = vocabulary
  @E.protoMerged static elementSetup = {
    DOMElement: DOMSpellViewerElement,
    // clicking the program's text must not move focus to its first button
    delegatesFocus: false
  } satisfies Partial<E.ElementSetup>

  declare readonly domElement: DOMSpellViewerElement

  constructor(...args: ConstructorParameters<typeof E.UIComponent>) {
    super(...args)
    // where `assets` says as we join the page, else beside this script (read once:  a component is built untracked)
    const assets = new URL(this.assets ?? BUNDLE, document.baseURI).href
    void adoptShadowStyles(this.domElement.renderRoot, assets)
  }

  /**
   * The program draws in our shadow root:  a table of rows there is styled by the table's page sheet,
   * which the document's adopted sheets don't reach inside a shadow root.
   */
  onMount() {
    const mounted = super.onMount()
    // once the runtime is loaded;  un-awaited on purpose
    void UI.load()
      .then(() => UI.styles.adoptPageSheetsInto(this.domElement.renderRoot))
      .catch((error: unknown) => console.error(error))
    return mounted
  }

  ////////////////
  // ## A root
  ////////////////

  /** What the root loads is in our shadow root too:  the widgets the runner draws. */
  protected get contentRoots(): readonly ParentNode[] {
    return [this.domElement, this.domElement.renderRoot]
  }

  /**
   * A spell tag inside us (`<spell-editor>`) loads from its own script beside ours (`spell-editor.js`),
   * the first time one appears.
   * - Each of our element families (`SPELL_FAMILIES`):  `<tag>.js`, as `vite.element.config.ts` names its script.
   * - NEVER another `spell-*` tag:  the core draws its own as plain markers (`<spell-more-below>`,
   *   `<spell-context-menu>` ...), which no script defines;  loading one was a 404 on every page.
   */
  protected ownTagLoader(tag: string): (() => Promise<void>) | undefined {
    if (!SPELL_FAMILIES.has(tag)) return undefined
    return () => import(/* @vite-ignore */ new URL(`${tag}.js`, BUNDLE).href).then(() => undefined)
  }

  /** Never a scrolling box, whatever our size:  the runner lays out and scrolls its own panes. */
  protected get scrolls(): boolean {
    return false
  }

  /**
   * Where the built-in icon packs are:  `icon-packs/` in `assets`, else beside our script --
   * ours, even on a page whose Spell UI is its own (a docs page's, which has none to load).
   * - Built, they're beside our script:  beside `spell-solid.js`, whose chunk holds `BuiltInPacks`
   *   (`builtInFilesBesideTheirCode()`, `vite.shared.ts`;  pinned by `element.build.test.ts`).
   * - In dev and tests (vite serving the source):  `undefined`, so Spell UI's source finds its own.
   */
  protected get iconAssets(): string | undefined {
    const { assets } = this
    if (!assets && !import.meta.env.PROD) return undefined
    return new URL(assets ?? BUNDLE, document.baseURI).href
  }

  ////////////////
  // ## What to run
  ////////////////

  /** What we run, as last worked out:  kept while what it's from doesn't change, so it isn't re-run. */
  private last?: { key: string; pushed: SpellCompiled | undefined; source: SpellAppSource | undefined }

  /**
   * What to run:  the SAME object while what it's from doesn't change;  `undefined` without anything.
   * - Code pushed to us if there is some (`run()`), else from our attributes.
   * - NOTE: `editor` isn't in `key`:  changing it drops pushed code, but NEVER re-runs what our attributes say.
   */
  get source(): SpellAppSource | undefined {
    const { project, src, scopes, name } = this
    const key = JSON.stringify([project, src, scopes, name])
    const pushed = this.pushed && this.domElement.pushedFor === pushedKey(this) ? this.pushed : undefined
    if (this.last?.key !== key || this.last.pushed !== pushed) {
      this.last = {
        key,
        pushed,
        source: pushed ? pushedSource(projectSource(pushed.projectId), pushed, name) : attributeSource()
      }
    }
    return this.last.source

    /** What to run from our attributes alone:  `undefined` without `project` or `src`. */
    function attributeSource(): SpellAppSource | undefined {
      const source = project ? projectSource(project) : src ? srcSource(src) : undefined
      if (!source) return undefined
      if (scopes) source.scopesUrl = new URL(scopes, document.baseURI).href
      if (name) source.name = name
      return source
    }
  }

  /**
   * An attribute saying what to run, or which editor feeds us, changed:  drop the code pushed to us for the old ones.
   * - Runs as we mount too, when nothing has changed:  code pushed before we joined the page stays.
   */
  @E.onChange(...PUSHED_FOR)
  protected onWhatToRunChanged() {
    const { domElement } = this
    if (domElement.pushedFor === undefined || domElement.pushedFor === pushedKey(this)) return
    domElement.pushedFor = undefined
    domElement.pushed = undefined
  }

  ////////////////
  // ## Fed by an editor
  ////////////////

  /**
   * Listen for our `editor`'s compiles on our root node (so it's found in a shadow root too),
   * and run what it compiled already, if anything:  it may have compiled before we joined the page.
   */
  @E.onChange("editor")
  protected onEditorChanged(selector: string | undefined) {
    if (!selector) return undefined
    const node = this.domElement.getRootNode()
    node.addEventListener(SPELL_COMPILED_EVENT, this.onCompiled)
    const compiled = editorCompiled(node as ParentNode, selector)
    if (compiled) this.domElement.run(compiled)
    return () => node.removeEventListener(SPELL_COMPILED_EVENT, this.onCompiled)
  }

  /**
   * A `SPELL_COMPILED_EVENT` on our root node:  run it, if it's from our `editor`.
   * - Reads `editor` as it is now:  a listener is only ever added for the current one.
   */
  private onCompiled = (event: Event) => {
    const selector = this.editor
    if (selector && isEditor(event.target, selector)) this.domElement.run((event as CustomEvent<SpellCompiled>).detail)
  }

  ////////////////
  // ## Running
  ////////////////

  /** What our runner lets us do, handed over by `<SpellAppRunner>`:  see `restart()`. */
  private controls?: SpellAppControls

  /** Run the program again, afresh:  code pushed to us too.  For our DOM element's `restart()`. */
  restart() {
    this.controls?.restart()
  }

  ////////////////
  // ## Drawing
  ////////////////

  /**
   * Each new run's site host, given a `base`:  the page's address is the site's (`RunSiteHost`), its sections looked for
   * in our shadow root;  none, the runner's own, which keeps the site's address to itself (`ViewerSiteHost`).
   * - ONE host while `base` stays the same, as the run page keeps one:  it hears the browser's Back and Forward once.
   */
  private get siteHost(): (() => RunSiteHost) | undefined {
    const { base } = this
    if (!base) return undefined
    if (this.urlSiteHost?.base !== base.replace(/\/+$/, ""))
      this.urlSiteHost = new RunSiteHost(base, this.domElement.renderRoot, undefined, { ownsHead: true })
    const host = this.urlSiteHost
    return () => host
  }

  /** The site host `siteHost` hands out, for `base` as it was. */
  private urlSiteHost?: RunSiteHost

  /** The site host handed out last, for our DOM element's `site`:  `undefined` with no `base`. */
  get siteHostShown(): RunSiteHost | undefined {
    return this.base ? this.urlSiteHost : undefined
  }

  /** Our size, as our inline style. */
  @E.onChange("width", "height")
  protected onSizeChanged(width: string | undefined, height: string | undefined) {
    this.domElement.style.width = cssSize(width)
    this.domElement.style.height = cssSize(height)
  }

  /** Leaving the page lets go of the app and its runtime, a microtask later:  a move in one go keeps it. */
  onDisconnect() {
    super.onDisconnect()
    const { domElement } = this
    E.afterSolidUpdate(() => {
      if (!domElement.isConnected) domElement.dispose()
    })
  }

  /**
   * Is the app laid out in markup inside us, e.g. `<spell-viewer><ui-row>...</ui-row></spell-viewer>`?
   * - Then that markup is the app's drawing, and its `to draw` isn't drawn (epic `drawable-thing` P9, Q10).
   * - Read as the runner starts:  markup added later doesn't switch a running app over.
   */
  get hasLayout(): boolean {
    return this.domElement.children.length > 0
  }

  /** The runner, or why there's nothing to run;  hidden while the root loads, if `display` says so. */
  protected content(): JSX.Element {
    return (
      <div class="SpellViewerContent" style={this.contentStyle}>
        <Show
          when={this.source}
          fallback={
            <div class="SpellAppError">
              {appTexts.inLanguage(() =>
                this.editor
                  ? this.translationForKey("waitingForEditor", { editor: this.editor })
                  : this.translationForKey("nothingToRun")
              )}
            </div>
          }
        >
          {(source) => (
            <SpellAppRunner
              source={source()}
              toolbar={this.toolbar}
              layout={this.hasLayout ? this.domElement : undefined}
              debug={this.debug}
              fluid={!cssSize(this.height)}
              runtimeUrl={new URL("spell-runtime.js", BUNDLE).href}
              builtInsUrl={new URL("core.scopes.js", BUNDLE).href}
              siteHost={this.siteHost}
              onOpen={(href) => this.send("spell-exploring", { href })}
              onControls={(controls) => (this.controls = controls)}
              // a project the server built, with mistakes:  its waiting box opens it in the editor
              editUrl={source().projectId && !source().compiled ? editorUrlFor(source().projectId!) : undefined}
            />
          )}
        </Show>
      </div>
    )
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`):  `pushed` as what it holds. */
export interface SpellViewer extends Omit<E.AttributeValues<typeof spellViewerVocabulary>, "pushed"> {
  pushed: SpellCompiled | undefined
}

/**
 * URL of the folder this bundle's in:  `spell-runtime.js`, and by default our `assets`, are beside it.
 * - NOTE: NOT `new URL(".", import.meta.url)`:  vite takes that for an asset to bundle, and inlines it.
 */
const BUNDLE = import.meta.url.slice(0, import.meta.url.lastIndexOf("/") + 1)

/**
 * Our element families a `<spell-viewer>` loads from beside its script (`ownTagLoader()`):
 * every folder of `src/app/components/` but its own, each built as `<tag>.js` (`vite.element.config.ts`).
 */
const SPELL_FAMILIES: ReadonlySet<string> = new Set(["spell-editor", "spell-code", "spell-markdown"])

/**
 * What to run for `src="<url>"`:  from anywhere, with what goes with it beside it.
 * - No code files (`call native`):  only Spell's server takes their types out, so a program calling one says
 *   it can't load it.
 */
function srcSource(src: string): SpellAppSource {
  const compiledUrl = new URL(src, document.baseURI).href
  const file = decodeURIComponent(new URL(compiledUrl).pathname.split("/").pop() ?? "")
  const isCompiled = file.endsWith(COMPILED_JS)
  return {
    name: isCompiled ? file.slice(0, -COMPILED_JS.length) : file,
    compiledUrl,
    scopesUrl: isCompiled ? compiledUrl.replace(/\.spell\.js(?=$|[?#])/, SCOPES_JS) : undefined,
    declarationsUrl: isCompiled ? compiledUrl.replace(/\.spell\.js(?=$|[?#])/, DECLARATIONS_JSON) : undefined,
    wordsUrl: isCompiled ? compiledUrl.replace(/\.spell\.js(?=$|[?#])/, WORDS_JS) : undefined,
    importUrl: (id) => new URL(`${id.slice(id.lastIndexOf("/") + 1)}${COMPILED_JS}`, compiledUrl).href,
    importDeclarationsUrl: (id) =>
      new URL(`${id.slice(id.lastIndexOf("/") + 1)}${DECLARATIONS_JSON}`, compiledUrl).href,
    importWordsUrl: (id) => new URL(`${id.slice(id.lastIndexOf("/") + 1)}${WORDS_JS}`, compiledUrl).href
  }
}

/** `width` / `height` attribute `value` as a CSS size:  `""` for `fluid`, or none. */
function cssSize(value: string | null | undefined): string {
  return !value || value === "fluid" ? "" : value
}
