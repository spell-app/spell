import { For, Show, createMemo, createSignal, onCleanup } from "solid-js"
import type { RouteSectionProps } from "@solidjs/router"

import { Dragging } from "spell/util/Dragging"
import type { PropertyOrigin } from "spell/ui/components/ui-property-editor/UIPropertyEditor.types"
import { SP } from "spell/parser/spell"
import { appTexts, type AppTextKey } from "spell/app/app/ui/AppTexts"
import { editor } from "spell/app/app/editor"
import { editorPrefs } from "spell/app/app/editorPrefs"
import { Design, SpellPage, on, rememberedSizes } from "spell/app/app/solid"
import { OwnEditor } from "spell/app/app/solid/InspectorView"
import sitePageFieldsEn from "spell/app/spaces/@spell/editor/spell-editor/SitePage.editor.spell"
import sitePageFieldsEs from "spell/app/spaces/@spell/editor/spell-editor/SitePage.editor.es.spell"
import { editorHotkeys } from "./editorHotkeys"
import { followRoute } from "./followRoute"
import { PageStories, type PageStory, type StoryUser } from "./PageStories"

import { SiteBoardView } from "./SiteBoardView"
import { SiteData } from "./SiteData"
import { SiteEdits, type SitePart } from "./SiteEdits"
import type { ProjectIndex } from "./SitePlaces"
import { SiteGroupPage, SitesHomePage } from "./SiteGroupPage"
import { SITE_PAGE_FIELDS, SitePageFields, type SitePageFieldName, type SitePageLayout } from "./SitePageFields"
import { SiteWrites } from "./SiteWrites"
import { EditorToolbar } from "./SpellEditor"

import "./SiteEditorPage.css"

/****************
 * ### `<SiteEditorRoute>`
 * The site editor's route, `/site/<address>` (epic `mockup` P4):
 * no address shows every site (`<SitesHomePage>`), a group's address its sites (`<SiteGroupPage>`),
 * a project's its site's editor.
 ****************/
export function SiteEditorRoute(props: RouteSectionProps) {
  const address = () => (props.params.address as string | undefined)?.replace(/\/+$/, "")
  const group = createMemo(() => SiteGroupPage.groupAt(address()))
  return (
    <Show when={address()} fallback={<SitesHomePage />}>
      <Show when={group()} fallback={<SiteProjectRoute params={props.params} />}>
        {(path) => <SiteGroupPage group={path()} />}
      </Show>
    </Show>
  )
}

/**
 * The project `/site/<project>` names, in `<SiteEditorPage>`.
 * - It loads as it does for Edit and Run (`followRoute()`), with the page `site`:
 *   the URL stays the project's, whichever file the editor shows.
 */
function SiteProjectRoute(props: { params: RouteSectionProps["params"] }) {
  followRoute(
    () => props.params,
    () => "site"
  )
  return <SiteEditorPage />
}

/****************
 * ### `<SiteEditorPage>`
 * A site's editor:  its pages as a board of cards, and the picked page's form (epic `mockup` P4, Q4 B).
 * - Its own page in the editor app, as the theme editor is:  the editor itself is untouched.
 * - The board, on the left:  a block per section, a card per page, dialog and sidebar (`<SiteBoardView>`);
 *   a click picks it, a double click opens it in Edit, at the line that declares it, with "Back to the site" in the
 *   editor's bar;  dragging moves it, or drops it into another page as its first page.
 *   - Its bar:  the Pages / Data switch, "Add a page", "Add a section" and "Run the site".
 *   - No tree of the pages beside it since epic `mockup` I13:  the board does all it did.
 * - The form, on the right:  the picked part's name, title and address;  its address's parameters, read only.
 *   - Under a header bar, `Page films page`, with the page's State at its right end;  its fields laid out by the
 *     editor's own `SitePage.editor.spell`, each with its (i), two to a row once the pane's dragged wider
 *     (`<SitePartForm>`, epic `system-page` P6).
 *   - A page's STORIES under it (epic `mockup` P6):  what it must let people do, plain lines or Agile stories,
 *     to add, tick off, change, reorder and delete (`<SitePageStories>`);  each card counts them.
 * - The two panels are the editor's own panes (`EditorColumns`, `SplitPane`), so they look as Edit's do in every theme:
 *   drag between them to resize, the board taking the difference;  their widths are remembered (`rememberedSizes()`).
 * - Every change is ONE step of the editor's history, written into the site's file (`SiteWrites`):
 *   ⌘Z takes it back, ⌘S saves it (the editor's own keys, `editorHotkeys()`).
 * - A project that isn't a site says so, and how to make one.
 * - Its Data tab (epic `mockup` P11):  the places the site reads, as a NERD whose boxes turn over to their ERD,
 *   and a collection's sample rows to edit (`<SiteData>`).
 * - NOT yet:  live thumbnails of each page on its card.
 ****************/
export function SiteEditorPage() {
  // the editor's own keys:  ⌘Z and ⇧⌘Z take back the site's changes, ⌘S saves
  editorHotkeys(() => false)
  const parts = createMemo(() => SiteWrites.parts() ?? [])
  const all = createMemo(() => SiteEdits.allParts(parts()))
  const [picked, setPicked] = createSignal<string>()
  const [tab, setTab] = createSignal<SiteEditorTab>("pages")
  const columns = rememberedSizes(() => SITE_COLUMNS)
  const pickedPart = createMemo(() => all().find((part) => part.name === picked()))
  // the pane's width, so its form goes to two columns once it's dragged wider (epic `system-page` P6, Q21)
  const [paneWidth, setPaneWidth] = createSignal(0)
  const formColumns = () => (paneWidth() >= TWO_COLUMNS_FROM ? 2 : 1)
  const watching = new ResizeObserver(([entry]) => setPaneWidth(entry?.contentRect.width ?? 0))
  onCleanup(() => watching.disconnect())
  const measured = (pane: HTMLElement) => watching.observe(pane)
  const addPage = () => {
    const address = SiteEditorPage.freeAddress(all())
    const name = SiteWrites.addPage(address, appTexts.text("siteNewPageTitle"))
    if (!name) return
    setPicked(name)
    setTab("pages")
  }
  /** A new section at the board's end, picked so its title can be typed in the form (epic `mockup` T36). */
  const addSection = () => {
    const name = SiteWrites.addSection()
    if (!name) return
    setPicked(name)
    setTab("pages")
  }
  return (
    <SpellPage id="SiteEditorPage" fillWindow dark rows>
      <EditorToolbar mode="site" />
      <Show
        when={SiteWrites.siteFile()}
        fallback={
          <p class="SiteEditorPage-empty">
            {editor.project
              ? appTexts.text("siteNotASite", { project: editor.project.projectName ?? editor.project.path })
              : ""}
          </p>
        }
      >
        <ui-split-panel
          class="EditorColumns SiteEditorPage"
          columns={columns.sizes()}
          grows="first"
          min-size={MIN_PANEL_SIZE}
          resizable
          ref={on("ui-changed", columns.keep)}
        >
          <div class="SplitPane">
            <main class="board">
              <header>
                <span class="title">
                  <h1>{appTexts.text("siteEditorTitle", { project: editor.project?.projectName ?? "" })}</h1>
                </span>
                <ui-buttons size="small" class="tabs">
                  <ui-button
                    appearance={tab() === "pages" ? undefined : "basic"}
                    icon="sitemap"
                    aria-pressed={tab() === "pages" ? "true" : "false"}
                    onClick={() => setTab("pages")}
                  >
                    {appTexts.text("siteTabPages")}
                  </ui-button>
                  <ui-button
                    appearance={tab() === "data" ? undefined : "basic"}
                    icon="database"
                    aria-pressed={tab() === "data" ? "true" : "false"}
                    onClick={() => setTab("data")}
                  >
                    {appTexts.text("siteTabData")}
                  </ui-button>
                </ui-buttons>
                <span class="end">
                  <ui-button size="small" appearance="basic" icon="plus" onClick={addPage}>
                    {appTexts.text("siteAddPage")}
                  </ui-button>
                  <ui-button size="small" appearance="basic" icon="plus" onClick={addSection}>
                    {appTexts.text("siteAddSection")}
                  </ui-button>
                  <ui-button size="small" appearance="basic" icon="play" onClick={() => void editor.showRunner()}>
                    {appTexts.text("siteRunSite")}
                  </ui-button>
                </span>
              </header>
              <Show when={tab() === "data"}>
                <SiteData
                  projectId={editor.project?.projectId ?? ""}
                  contents={editor.project?.contents as ProjectIndex | undefined}
                />
              </Show>
              <Show when={tab() === "pages"}>
                <div class="cards">
                  <SiteBoardView
                    parts={parts()}
                    picked={picked()}
                    titleOf={SiteEditorPage.cardTitleOf}
                    lineOf={SiteEditorPage.lineOf}
                    storiesLineOf={SiteEditorPage.storiesLineOf}
                    iconOf={(part) => part.icon}
                    thumbnailOf={SiteEditorPage.thumbnailOf}
                    editLabelOf={SiteEditorPage.editLabelOf}
                    onPick={setPicked}
                    onOpen={SiteEditorPage.openInEdit}
                  />
                </div>
              </Show>
            </main>
          </div>
          <div class="SplitPane">
            <aside class="form" ref={measured}>
              <Show when={pickedPart()} fallback={<p class="quiet">{appTexts.text("sitePickOne")}</p>}>
                {(part) => (
                  <>
                    <SitePartForm part={part()} onRenamed={setPicked} columns={formColumns()} />
                    <Show when={part().kind === "page"}>
                      <SitePageStories name={part().name} />
                    </Show>
                    <div class="actions">
                      <ui-button
                        size="small"
                        appearance="basic"
                        icon="edit"
                        onClick={() => SiteEditorPage.openInEdit(part().name)}
                      >
                        {appTexts.text("siteOpenPage")}
                      </ui-button>
                      <Show when={part().kind === "page"}>
                        <ui-button
                          size="small"
                          appearance="basic"
                          icon="paint brush"
                          onClick={() => Design.showPage(part().name)}
                        >
                          {appTexts.text("siteDesignPage")}
                        </ui-button>
                      </Show>
                      <ui-button
                        size="small"
                        appearance="basic"
                        color="red"
                        icon="trash alternate outline"
                        onClick={() =>
                          void SiteWrites.removePart(part().name).then((isRemoved) => isRemoved && setPicked(undefined))
                        }
                      >
                        {appTexts.text("siteRemovePart", { name: SiteEditorPage.titleOf(part()) })}
                      </ui-button>
                    </div>
                  </>
                )}
              </Show>
            </aside>
          </div>
        </ui-split-panel>
      </Show>
    </SpellPage>
  )
}

/**
 * The editor's preference that remembers the two panels' widths, the board's and the form's, and those they start with.
 * - An id of its own:  the widths kept for three panels, the pages' tree on the left (until epic `mockup` I13),
 *   are under `siteEditor-columns`, never read again.
 */
const SITE_COLUMNS = { id: "siteEditor-boardAndForm", sizes: "*,320px" }

/**
 * How wide the pane's content must be before its form goes to two columns (Q21):  one at its usual 320px, two once
 * it's dragged about half as wide again.
 */
const TWO_COLUMNS_FROM = 440

/** The narrowest a dragged panel may get. */
const MIN_PANEL_SIZE = "180px"

/** A card's second line:  a page's address, else what it is (`/films/:film`, `Dialog`). */
SiteEditorPage.lineOf = (part: SitePart): string => part.address ?? appTexts.text(`siteKind.${part.kind}` as AppTextKey)

/**
 * A card's third line, on its own under the address (Owen):  how many of a page's stories are done, when it has some.
 * - e.g. `1 of 3 stories`;  `undefined` for a page with none, and for anything that isn't a page
 */
SiteEditorPage.storiesLineOf = (part: SitePart): string | undefined => {
  const stories = part.kind === "page" ? SiteWrites.storiesOf(part.name) : undefined
  if (!stories?.length) return undefined
  return appTexts.text("siteStoriesCount", { done: PageStories.doneIn(stories), count: stories.length })
}

/** What a part says:  its title, else its name. */
SiteEditorPage.titleOf = (part: SitePart): string => part.title ?? part.name

/**
 * What a part's card says:  its title, else its name;  a dialog's or sidebar's, without the word for its kind,
 * which the card's line and shape say already:  `settings dialog` => `Settings`.
 */
SiteEditorPage.cardTitleOf = (part: SitePart): string => {
  const title = SiteEditorPage.titleOf(part)
  if (part.title || part.kind === "page") return title
  const words = title.replace(/\s+(?:dialog|modal|sidebar|flyout)$/i, "")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** A part's thumbnail, as the address of its file:  its site line's, else its page's or view's own;  none has none. */
SiteEditorPage.thumbnailOf = (part: SitePart): string | undefined => {
  const thumbnail = part.thumbnail ?? SiteWrites.thumbnailOf(part.name)
  return thumbnail && SP.SpellUrls.fileUrl(`${editor.project?.path}/${thumbnail}`)
}

/** What the pencil in a card's corner says:  `Edit Films`, `Edit Settings` (epic `mockup` I24). */
SiteEditorPage.editLabelOf = (part: SitePart): string =>
  appTexts.text("siteEditPart", { name: SiteEditorPage.cardTitleOf(part) })

/** An address no page has yet, for a new page:  `/new-page`, then `/new-page-2` ... */
SiteEditorPage.freeAddress = (parts: readonly SitePart[]): string => {
  const taken = new Set(parts.map((part) => part.address))
  let address = NEW_PAGE_ADDRESS
  for (let number = 2; taken.has(address); number++) address = `${NEW_PAGE_ADDRESS}-${number}`
  return address
}

/**
 * Open part `name` in Edit, at the line that declares it (or lists it, for a page another project declares);
 * the editor's bar then offers "Back to the site" (`editor.cameFromSite`).
 * - NEVER throws:  a failure shows in the error banner.
 */
SiteEditorPage.openInEdit = (name: string): void => {
  SiteWrites.openPart(name).catch(editor.showError)
}

/** The board's tabs:  the site's pages, or the data it reads. */
type SiteEditorTab = "pages" | "data"

/** Where a new page goes, before a number makes it free. */
const NEW_PAGE_ADDRESS = "/new-page"

/****************
 * ### `<SitePartForm>`
 * The picked part's header and form (epic `system-page` P6):
 * - Its HEADER, the same bar as the board's:  what it is and its name as the Name field has it, `Page films page`
 *   (Q20);  a dialog, sidebar or section by its card's words, `Dialog Settings`.  A page's State at its right end.
 * - Its FORM, a `<ui-property-editor>` of the fields the editor's own `SitePage.editor.spell` lays out
 *   (`SitePageFields`, Q19):  each one's label, kind, values and (i) text from the file, drawn as the Inspector draws
 *   a type's own editor (`<OwnEditor>`);  a dialog or sidebar has only its name.
 *   - One column, or two when `columns` says (the pane, from its width:  Q21);  no width on any field.
 *   - The file missing or broken:  the form as it was before it, its fields named by their labels, and one warning.
 * - What's typed is held, and written when the field is left or Enter is pressed:  ONE step of the editor's
 *   history per change (`SiteWrites`), never one per keystroke.
 * - A name the site has already, or an address another page is at, is refused, and said in the error banner.
 ****************/
function SitePartForm(props: { part: SitePart; onRenamed: (name: string) => void; columns: number }) {
  const labels = () => ({
    name: appTexts.text("siteFieldName"),
    title: appTexts.text("siteFieldTitle"),
    address: appTexts.text("siteFieldAddress"),
    state: appTexts.text("siteFieldState"),
    live: appTexts.text("siteFieldLive"),
    parameters: appTexts.text("siteFieldParameters")
  })
  const layout = createMemo(() => SitePartForm.layout(appTexts.lang))
  const isPage = () => props.part.kind === "page"
  const isGroup = () => props.part.kind === "group"
  /** The fields this part has:  a page's every one the file lays out (all six without it), anything else its name. */
  const names = (): SitePageFieldName[] => {
    if (!isPage()) return ["name"]
    return layout()?.fields.map(({ name }) => name) ?? [...SITE_PAGE_FIELDS]
  }
  /** What a field is called in the form's schema and value:  its name, or, with no file, its label (as before). */
  const key = (name: SitePageFieldName) => (layout() ? name : labels()[name])
  /** What the name field shows:  a group's own words, not what it's known by. */
  const shownName = () => (isGroup() ? (props.part.title ?? "") : props.part.name)
  const states = () => ["", ...(layout()?.values.state ?? PAGE_STATES.slice(1))]
  const schema = () => ({
    name: props.part.kind,
    attributes: names().map((name) =>
      name === "state"
        ? { name: key(name), kind: "enum", values: states(), description: "" }
        : { name: key(name), kind: "string", description: "" }
    )
  })
  const shown = (name: SitePageFieldName): string => {
    const { part } = props
    if (name === "name") return shownName()
    if (name === "parameters") return parametersOf(part.address) || appTexts.text("siteNoParameters")
    return part[name] ?? ""
  }
  const value = () => Object.fromEntries(names().map((name) => [key(name), shown(name)]))
  const origins = (): Record<string, PropertyOrigin> => ({
    [key("parameters")]: { kind: "worked out", readonly: true }
  })
  /** The form's markup:  the file's fields but State, which the header draws;  `""` with no file. */
  const formMarkup = () => {
    const found = layout()
    return found
      ? SitePageFields.markupOf(
          found,
          names().filter((name) => name !== "state")
        )
      : ""
  }
  /** State's field, for the header:  its label beside its select. */
  const stateMarkup = () => {
    const found = layout()
    if (!found || !isPage()) return ""
    return SitePageFields.markupOf(found, ["state"]).replace(/^<ui-property\b/, "<ui-property inline")
  }
  const typed = new Map<string, unknown>()
  const commit = () => {
    if (!typed.size) return
    const { part } = props
    const said = (field: SitePageFieldName) => typed.get(key(field)) as string | undefined
    const title = said("title")
    const address = said("address")
    const state = said("state")
    const live = said("live")
    const name = said("name")?.trim()
    const wasGroup = part.kind === "group"
    typed.clear()
    if (
      (title !== undefined && title !== (part.title ?? "")) ||
      (address !== undefined && address !== part.address) ||
      (state !== undefined && state !== (part.state ?? "")) ||
      (live !== undefined && live !== (part.live ?? ""))
    ) {
      SiteWrites.changePart(part.name, { title, address, state, live })
    }
    if (name && name !== shownName()) {
      // un-awaited:  the form isn't held up while the language worker finds the part's uses
      void SiteWrites.renamePart(part.name, name)
        .then((renamed) => {
          if (renamed) props.onRenamed(wasGroup ? SiteEdits.groupKey(name) : name)
        })
        .catch((error: unknown) => editor.showError(error))
    }
  }
  const writer = (write: { name: string; value: unknown }) => {
    typed.set(write.name, write.value)
    return true
  }
  /** A field left, changed, or Enter pressed in `form`:  commit, after the field's own handlers. */
  const commitsFrom = (form: HTMLElement) => {
    // after the field's own handlers:  its value reaches `writer` as the same event goes on
    const commitSoon = () => setTimeout(commit)
    form.addEventListener("focusout", commitSoon)
    form.addEventListener("change", commitSoon)
    form.addEventListener("keydown", (event) => {
      if (event.key === "Enter") commitSoon()
    })
  }
  return (
    <>
      <header class="SitePartHeader">
        <span class="title">
          <h2>{SitePartForm.headingOf(props.part, shownName())}</h2>
        </span>
        <Show when={stateMarkup()}>
          {(markup) => (
            <ui-property-editor
              class="SitePartState"
              schema={schema()}
              value={value()}
              compact=""
              writer={writer}
              ref={commitsFrom}
            >
              <OwnEditor markup={markup()} />
            </ui-property-editor>
          )}
        </Show>
      </header>
      <ui-property-editor
        class={{ SitePartForm: true, wide: props.columns > 1 }}
        schema={schema()}
        value={value()}
        origins={origins()}
        compact=""
        columns={props.columns}
        writer={writer}
        ref={commitsFrom}
      >
        <Show when={formMarkup()}>{(markup) => <OwnEditor markup={markup()} />}</Show>
      </ui-property-editor>
    </>
  )
}

/**
 * The pane's fields in `language`, from the editor's own `SitePage.editor.spell` (its Spanish copy for `es`);
 * `undefined` when it's missing or broken, said once in the console, as is each field it can't write.
 */
SitePartForm.layout = (language: string): SitePageLayout | undefined => {
  const isSpanish = language === "es"
  const found = SitePageFields.of(
    isSpanish ? sitePageFieldsEs : sitePageFieldsEn,
    SitePageFields.editorNameFor(isSpanish ? "es" : "en")
  )
  if (!warned.has(language)) {
    warned.add(language)
    const file = isSpanish ? "SitePage.editor.es.spell" : "SitePage.editor.spell"
    if (!found) console.warn(`The site editor's ${file} has no fields it can draw:  its form is drawn as before it`)
    else if (found.leftOut.length) {
      console.warn(`The site editor's ${file} names fields it can't write, left out:  ${found.leftOut.join(", ")}`)
    }
  }
  return found
}

/** The languages whose fields file has been said to be missing, broken or naming what it can't write:  once each. */
const warned = new Set<string>()

/**
 * What the pane's header says for `part`:  its kind, and a page's name as the Name field has it, `Page films page`
 * (Q20);  a dialog's, sidebar's or section's as its card says it, `Dialog Settings`.
 */
SitePartForm.headingOf = (part: SitePart, shownName: string): string => {
  const kind = appTexts.text(`siteKind.${part.kind}` as AppTextKey)
  return `${kind} ${part.kind === "page" ? shownName : SiteEditorPage.cardTitleOf(part)}`
}

/** The states a page may be in:  none said, then the site language's four (epic `mockup` P13, T14). */
const PAGE_STATES = ["", "old", "new", "mocked", "built"]

/** The parameters an address names, `:film`, as words:  `film`;  `""` for none. */
function parametersOf(address: string | undefined): string {
  return [...(address ?? "").matchAll(/:([\p{L}\p{N}_-]+)/gu)].map(([, name]) => name).join(", ")
}

/****************
 * ### `<SitePageStories>`
 * A page's STORIES, under its form (epic `mockup` P6, Q12):  what it must let people do, kept with the page for good.
 * - Each a row:  a thumb to drag it by (or move it with the arrow keys), its box to tick it off, its words' field,
 *   then a thin rule and its details' field (epic `system-page` P6), each growing with its text;
 *   and a button to delete it, which asks first unless Option is held.
 *   - The rule and the details show when it has details, or while you're in that story.
 *   - Written back as its words, a line `----`, then its details (`PageStories.joined()`).
 * - GROUP BY USER, a switch in its heading, remembered as the panes' widths are (`editorPrefs`):
 *   a heading per user its stories' words say they're for, `As a fan`, in the order they first come;
 *   stories with none under "Other stories", last (`PageStories.whoOf()`).
 *   - Each then reads `… I want to …`:  a change writes its words back whole, `As a fan, I want to …`;
 *     typing another user's lead moves it to them.
 *   - "Add a story" at each group's end starts with its user;  dragging moves a story within its group.
 * - "Add a story" adds an empty one, its field showing the shape to fill in:  `As a …, I want …, so that …`.
 * - Every change is ONE step of the editor's history, written into the page's own file (`SiteWrites.changeStories()`);
 *   typed words are written when the field is left, never once a keystroke.
 * - A page another project declares (a notebook a site imports) says its stories are written there.
 ****************/
function SitePageStories(props: { name: string }) {
  const stories = createMemo(() => SiteWrites.storiesOf(props.name))
  const [grouped, setGrouped] = createSignal(!!editorPrefs.get<boolean>(GROUP_STORIES_PREF))
  const group = (on: boolean) => {
    editorPrefs.set(GROUP_STORIES_PREF, on)
    setGrouped(on)
  }
  const groups = createMemo(() => SitePageStories.groupsOf(stories() ?? [], grouped()))
  const write = (next: PageStory[]) => SiteWrites.changeStories(props.name, next)
  const changed = (story: PageStory, change: Partial<PageStory>) =>
    write((stories() ?? []).map((each) => (each === story ? { ...each, ...change } : each)))
  /** Words typed for `story`:  whole, or, grouped, after its user's lead, which is written back with them. */
  const wordsTyped = (story: PageStory, typed: string, user: StoryUser | undefined) => {
    const words = user ? PageStories.withUser(user.heading, typed) : typed
    changed(story, { text: PageStories.joined(words, PageStories.partsOf(story.text).details) })
  }
  const detailsTyped = (story: PageStory, typed: string) =>
    changed(story, { text: PageStories.joined(PageStories.partsOf(story.text).words, typed) })
  /** `story` moved to place `at` among `among`, the stories of its group (all of them, ungrouped). */
  const movedTo = (story: PageStory, at: number, among: readonly PageStory[]) => {
    const list = stories() ?? []
    const from = among.indexOf(story)
    if (from < 0 || at === from || at < 0 || at >= among.length) return
    const order = [...among]
    order.splice(from, 1)
    order.splice(at, 0, story)
    // the group's places in the whole list stay its own:  its stories fill them in their new order
    const next = order.values()
    write(list.map((each) => (among.includes(each) ? next.next().value! : each)))
  }
  /** Arrow up or down on a thumb moves its story, and the focus with it:  rows stay put, their stories change. */
  const movedByKey = (event: KeyboardEvent, story: PageStory, among: readonly PageStory[]) => {
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0
    if (!by) return
    event.preventDefault()
    const at = among.indexOf(story) + by
    movedTo(story, at, among)
    const rows = (event.currentTarget as HTMLElement).closest("ol")!.children
    rows[at]?.querySelector<HTMLElement>(".thumb")?.focus()
  }
  const removed = async (story: PageStory, event: MouseEvent) => {
    if (!event.altKey && !(await editor.confirm({ message: appTexts.text("siteStoryConfirmRemove") }))) return
    write((stories() ?? []).filter((each) => each !== story))
  }
  const added = (story: PageStory) => write([...(stories() ?? []), story])
  return (
    <section class="SitePageStories" aria-label={appTexts.text("siteStories")}>
      <div class="heading">
        <h3>{appTexts.text("siteStories")}</h3>
        <Show when={stories()?.length}>
          <ui-checkbox
            appearance="toggle"
            selected={grouped()}
            ref={on<{ selected: boolean }>("ui-changed", (event) => group(event.detail.selected))}
          >
            {appTexts.text("siteStoriesGroup")}
          </ui-checkbox>
        </Show>
      </div>
      <Show
        when={stories()}
        fallback={<p class="quiet">{appTexts.text("siteStoriesElsewhere", { name: props.name })}</p>}
      >
        {(list) => (
          <>
            <Show when={list().length} fallback={<p class="quiet">{appTexts.text("siteStoriesNone")}</p>}>
              <For each={groups()} keyed={false}>
                {(each) => (
                  <div class="group">
                    <Show when={grouped()}>
                      <h4>{each().heading || appTexts.text("siteStoriesOther")}</h4>
                    </Show>
                    <ol>
                      <For each={each().stories} keyed={false}>
                        {(story) => {
                          const user = () => (grouped() ? PageStories.whoOf(parts().words) : undefined)
                          const parts = () => PageStories.partsOf(story().text)
                          return (
                            <li class={{ done: !!story().done, "has-details": !!parts().details }}>
                              <button
                                type="button"
                                class="thumb"
                                aria-label={appTexts.text("siteStoryMove")}
                                title={appTexts.text("siteStoryMove")}
                                onPointerDown={(event) => {
                                  const moving = story()
                                  const among = each().stories
                                  startStoryMove(event, (at) => movedTo(moving, at, among))
                                }}
                                onKeyDown={(event) => movedByKey(event, story(), each().stories)}
                              >
                                <ui-icon name="grip vertical" />
                              </button>
                              <input
                                type="checkbox"
                                checked={!!story().done}
                                aria-label={appTexts.text("siteStoryDone")}
                                onChange={(event) => changed(story(), { done: event.currentTarget.checked })}
                              />
                              <div class="story">
                                <div class="words">
                                  <Show when={user()}>
                                    <span class="lead" title={user()!.heading}>
                                      …
                                    </span>
                                  </Show>
                                  <textarea
                                    class="text"
                                    value={user()?.rest ?? parts().words}
                                    placeholder={appTexts.text(user() ? "siteNewStoryGrouped" : "siteNewStory")}
                                    aria-label={appTexts.text("siteStoryWords")}
                                    onChange={(event) => wordsTyped(story(), event.currentTarget.value.trim(), user())}
                                  />
                                </div>
                                <div class="details">
                                  <hr />
                                  <textarea
                                    value={parts().details}
                                    placeholder={appTexts.text("siteStoryDetails")}
                                    aria-label={appTexts.text("siteStoryDetails")}
                                    onChange={(event) => detailsTyped(story(), event.currentTarget.value.trim())}
                                  />
                                </div>
                              </div>
                              <span class="actions">
                                <ui-button
                                  size="mini"
                                  appearance="basic"
                                  icon="trash alternate outline"
                                  aria-label={appTexts.text("siteStoryRemove")}
                                  title={appTexts.text("siteStoryRemove")}
                                  onClick={(event: MouseEvent) =>
                                    void removed(story(), event).catch((error) => editor.showError(error))
                                  }
                                />
                              </span>
                            </li>
                          )
                        }}
                      </For>
                    </ol>
                    <Show when={grouped() && each().heading}>
                      <div class="add">
                        <ui-button
                          size="small"
                          appearance="basic"
                          icon="plus"
                          onClick={() => added(PageStories.newStory(`${each().heading}, `))}
                        >
                          {appTexts.text("siteAddStory")}
                        </ui-button>
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </Show>
            <div class="add">
              <ui-button size="small" appearance="basic" icon="plus" onClick={() => added(PageStories.newStory(""))}>
                {appTexts.text("siteAddStory")}
              </ui-button>
            </div>
          </>
        )}
      </Show>
    </section>
  )
}

/**
 * `stories` in groups, as the list draws them:  ungrouped, one group of them all;
 * grouped, one per user their words say they're for, in the order each first comes, `heading` its lead as first
 * written (`As a fan`);  those with none last, `heading` `""`.
 */
SitePageStories.groupsOf = (stories: readonly PageStory[], grouped: boolean): StoryGroup[] => {
  if (!grouped) return [{ heading: "", stories: [...stories] }]
  const byUser = new Map<string, StoryGroup>()
  const others: PageStory[] = []
  for (const story of stories) {
    const user = PageStories.whoOf(PageStories.partsOf(story.text).words)
    if (!user) {
      others.push(story)
      continue
    }
    const group = byUser.get(user.key) ?? { heading: user.heading, stories: [] }
    group.stories.push(story)
    byUser.set(user.key, group)
  }
  return [...byUser.values(), ...(others.length ? [{ heading: "", stories: others }] : [])]
}

/** Stories under one heading:  a user's, or `""`, the rest. */
type StoryGroup = { heading: string; stories: PageStory[] }

/** The editor's preference that remembers whether the stories are grouped by user. */
const GROUP_STORIES_PREF = "siteEditor-groupStoriesByUser"

/** The attribute saying where a dragged story would land:  `before` or `after` its row. */
const STORY_DROP = "data-drop"

/** The attribute on the story being dragged. */
const STORY_MOVING = "data-being-moved"

/**
 * A press on a story's thumb:  once dragged, a line shows where it would land, and `onMoved` hears where it did.
 * - Escape moves nothing;  so does a drop back where it started.
 */
function startStoryMove(event: PointerEvent, onMoved: (at: number) => void): void {
  if (event.button !== 0) return
  const row = (event.currentTarget as HTMLElement).closest("li")!
  const rows = [...row.parentElement!.children] as HTMLElement[]
  const from = rows.indexOf(row)
  let marked: HTMLElement | undefined
  let landing = from
  const stop = () => {
    marked?.removeAttribute(STORY_DROP)
    row.removeAttribute(STORY_MOVING)
  }
  new Dragging(row, event, {
    carried: [row],
    follows: false,
    placing: (_x, y) => {
      row.setAttribute(STORY_MOVING, "")
      const above = rows.findIndex((each) => {
        const { top, bottom } = each.getBoundingClientRect()
        return y < (top + bottom) / 2
      })
      const gap = above < 0 ? rows.length : above
      landing = gap > from ? gap - 1 : gap
      marked?.removeAttribute(STORY_DROP)
      marked = landing === from ? undefined : rows[above < 0 ? rows.length - 1 : gap]
      marked?.setAttribute(STORY_DROP, above < 0 ? "after" : "before")
    },
    onDrop: () => {
      stop()
      onMoved(landing)
    },
    onCancel: stop
  })
}
