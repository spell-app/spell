import { For, Show, createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js"
import type { JSX } from "@solidjs/web"

import type { E } from "spell/element"
import type { UIItem } from "spell/ui/components/ui-item"

import { editor, runtimeCore } from "spell/app/app/editor"
import { runSite } from "spell/app/app/pages/RunSite"
import { appTexts } from "spell/app/app/ui/AppTexts"
import { EDITOR_FRAME, EDITOR_OWN } from "spell/app/app/ui/ui.types"
import { SpellElement } from "spell/app/app/runner/SpellElement"
import { DesignSamples, type Sample } from "./DesignSamples"
import { DESIGNED, Inspector, OwnEditorPage, SCALED_UP, THING_ICON } from "./Inspector"
import { EditorTours } from "./EditorTours"
import { on } from "./on"
import { MenuPopup } from "./Palette"

import {
  setChosenSample,
  Design,
  TWO_SIDED,
  chosenSample,
  type DesignShowing,
  type DesignSize,
  FIT,
  type DesignBit,
  EDITOR_BIT
} from "./Design"

// the look is here, with what it draws:  loaded with it, never in the editor's first load (epic `solid-2-final` J20)
import "./Design.css"

/****************
 * ### `<DesignStage>`
 * Design, in the app pane:  its toolbar across the top (`<DesignToolbar>`), the bit picked drawn large under it.
 * - A drawing:  one thing of the view, drawn on its own, large, scaled to fit (`<FitInside>`), face up for its
 *   front and down for its back (Q59 A).
 * - The property editor:  drawn large, as the Inspector draws it (`<OwnEditorPage>`), the thing drawn small beside it,
 *   drawn again as it changes (Q58 C).
 * - A site's page:  the app itself, showing that page, as its own links would (`runSite`;  Q64 A);
 *   a page whose address takes a value shows the first one, `/films/1` for `/films/:film`.
 * - Drawn on the programs' runtime, as the editor's zones are (`runtimeCore()`):  a live edit draws it again in place,
 *   and the Inspector's changes to its thing redraw it.
 * - Its thing:  a new one, made with the settings of the one selected in the app, else with its starting values;
 *   never added to the app, so the game never sees it.  A new one again when the app restarts.
 * - The thing is selected in the Inspector as it's drawn, so its settings can be changed there.
 * - Its own drawing and its editor's elements are the Inspector's parts (`DESIGNED`, `<OwnEditorPage>`):
 *   the palette's drops and clicks, moves, cut, copy and paste write into the view's file and its editor's.
 * - `program`:  the app's own drawing, hidden while a view's bit shows, and none of the Inspector's parts (`EDITOR_OWN`).
 ****************/
export function DesignStage(props: { program: () => HTMLElement | undefined }): JSX.Element {
  const picked = createMemo(() => (Design.isShowing ? Design.picked : undefined))
  const showsView = createMemo(() => Design.isShowing && picked()?.kind !== "page")
  createEffect(showsView, (isHidden) => {
    const program = props.program()
    program?.toggleAttribute(EDITOR_OWN, isHidden)
    // drawn only while Design shows (`Design.tsx`):  so it leaves the app as it found it
    return () => program?.removeAttribute(EDITOR_OWN)
  })
  // a page's size is the app's own width (Q65):  a device's, or the width typed
  const pageWidth = createMemo(() => (Design.isShowing && !showsView() ? Design.widthOf(Design.size) : undefined))
  createEffect(pageWidth, (width) => {
    const program = props.program()
    if (!program) return
    program.style.maxWidth = width ? `${width}px` : ""
    program.style.marginInline = width ? "auto" : ""
    return () => {
      program.style.maxWidth = ""
      program.style.marginInline = ""
    }
  })
  // the code's cursor moving into a drawing picks it (Q63 B), and its view, one of the file's (T132)
  const atCursor = createMemo(() => {
    const at = Design.isShowing ? Design.atCursor : undefined
    return at && `${at.bit.name}|${at.bit.key}`
  })
  createEffect(atCursor, (place) => {
    const at = place && untrack(() => Design.atCursor)
    if (at) Design.pick(at.bit)
  })
  // a page picked:  the running site shows it, as its own links would (Q64 A)
  const pageAddress = createMemo(() => {
    const bit = picked()
    if (bit?.kind !== "page" || !bit.address || !editor.isRunningSite) return undefined
    return `${addressToShow(bit.address)}#${editor.programRuns}`
  })
  createEffect(pageAddress, (shown) => {
    if (shown) runSite.heard(shown.replace(/#\d+$/, ""))
  })
  const viewClass = createMemo(() => {
    void editor.programRuns
    const view = showsView() ? Design.view : undefined
    return view && (runtimeCore()?.things.classNamed(view.classNames[0]!) as ViewClass | undefined)
  })
  // the gallery's samples (P38, Q61):  the saved ones, else made from the view's choices
  const samples = createMemo((): Sample[] => {
    const view = Design.view
    const Class = viewClass()
    const path = editor.file?.path
    if (!view || !Class || !path) return []
    const saved = DesignSamples.saved(view, path, Class)
    // a two sided view's made ones start face up:  each suit shows
    const start = view.classNames.includes(TWO_SIDED) ? { direction: "up" } : {}
    if (saved.length) return saved
    const startName = appTexts.text("designSampleStart", { view: view.name.toLowerCase() })
    // made untracked, as `thing()` is:  a new one's `when creating` reads and writes its own fields, which ran this
    // again, a new one each time, forever (a card image's, epic `editor` T132)
    return untrack(() => DesignSamples.made(Class, start, startName))
  })
  const chosen = createMemo(() => {
    const sample = chosenSample()
    return sample?.path === editor.file?.path ? samples().find((each) => each.name === sample?.name) : undefined
  })
  // a new one for each frame (`showing`, `size`):  a drawing moved to another box is drawn afresh there
  const thing = createMemo(() => {
    const Class = viewClass()
    // the property editor's card, beside it, face up too (Q59 A)
    const side = picked()?.side ?? (Design.view?.classNames.includes(TWO_SIDED) ? "front" : undefined)
    const settings = chosen()?.settings
    void Design.showing
    void Design.size
    return Class ? untrack(() => thingFor(Class, side, settings)) : undefined
  })
  const drawn = createMemo(() => {
    const shown = thing()
    const core = runtimeCore()
    if (!shown || !core) return undefined
    const element = untrack(() => core.drawThing(shown)) as unknown as Element | null
    element?.setAttribute(DESIGNED, "")
    return element ?? undefined
  })
  const hasEditor = createMemo(() => {
    void editor.edits
    const shown = thing()
    return !!shown && !!Inspector.ownEditorOf(shown)
  })
  const isEditorPicked = () => picked()?.kind === "editor" && hasEditor()
  const isGallery = () => Design.showing === "gallery" && !isEditorPicked()
  // the Design tour offers itself the first time the Gallery opens (epic `editor` P40), unless taken before
  createEffect(isGallery, (gallery) => {
    if (gallery) EditorTours.offer("design")
  })
  // selected as it's drawn:  the Inspector changes its thing
  createEffect(
    () => (isGallery() ? undefined : drawn()),
    (element) => {
      if (element) requestAnimationFrame(() => element.isConnected && Inspector.select(element))
    }
  )
  return (
    <Show when={Design.isShowing}>
      <div class={["DesignStage", { page: !showsView() }]}>
        <DesignToolbar
          picked={picked()}
          hasEditor={hasEditor()}
          showsView={showsView() && !!Design.view && !!viewClass()}
          isGallery={isGallery()}
          addable={() => selectedOf(viewClass()) ?? thing()}
          onAdded={(name) => setChosenSample({ path: editor.file!.path, name })}
        />
        <Show when={showsView()}>
          <div class={["DesignCanvas", { editing: isEditorPicked(), gallery: isGallery() }]}>
            <Show
              when={Design.view && (isGallery() ? viewClass() : drawn())}
              fallback={<p class="DesignWaiting">{appTexts.text(Design.view ? "designWaiting" : "designNothing")}</p>}
            >
              <Show
                when={isGallery()}
                fallback={
                  <>
                    <Show when={isEditorPicked()}>
                      <div class="DesignEditor">
                        <OwnEditorPage element={drawn()!} thing={thing()!} />
                      </div>
                    </Show>
                    <div class="DesignDrawing">
                      <SizedFrame scalesUp>
                        <div class="DesignView">{drawn()}</div>
                      </SizedFrame>
                    </div>
                  </>
                }
              >
                <SizedFrame scalesUp={false}>
                  <DesignGallery
                    samples={samples()}
                    Class={viewClass()!}
                    chosen={chosen()?.name}
                    onChosen={(name) => setChosenSample({ path: editor.file!.path, name })}
                  />
                </SizedFrame>
              </Show>
            </Show>
          </div>
        </Show>
      </div>
    </Show>
  )
}

/** A view's class in the running program:  made new with its settings. */
type ViewClass = new (settings?: Record<string, unknown>) => object

/** The thing of `Class` selected in the app, the gallery or Design's canvas, if one is:  what Add Sample adds. */
function selectedOf(Class: ViewClass | undefined): object | undefined {
  if (!Class) return undefined
  return Inspector.allSelected
    .map((part) => part.element && part.element.isConnected && SpellElement.thingOf(part.element))
    .find((value): value is object => !!value && value instanceof Class)
}

/****************
 * ### `<SizedFrame>`
 * What Design draws, at the size picked (`Design.size`, Q65 C):
 * - Fit:  as large as the pane holds (`<FitInside>`) when it `scalesUp`, one drawing;  the gallery as it is
 * - a phone, tablet or desktop:  in Spell UI's `<ui-device>`, at its screen's size, its own Rotate turning it
 * - a width typed:  in a box that wide, the pane's height
 ****************/
function SizedFrame(props: { scalesUp: boolean; children: JSX.Element }): JSX.Element {
  const size = () => Design.size
  return (
    <Show
      when={size().device !== "fit" ? size() : undefined}
      fallback={
        <Show when={size().width} fallback={props.scalesUp ? <FitInside>{props.children}</FitInside> : props.children}>
          {(width) => (
            <div class="DesignWidth" style={{ width: `${width()}px` }}>
              {props.children}
            </div>
          )}
        </Show>
      }
    >
      {(device) => (
        <ui-device
          class="DesignDevice"
          device={device().device as "phone" | "tablet" | "desktop"}
          orientation={device().isLandscape ? "landscape" : "portrait"}
          controls="rotate"
          {...{ [EDITOR_FRAME]: "" }}
          ref={on<{ orientation: string }>("ui-changed", (event) =>
            Design.setSize({ ...untrack(size), isLandscape: event.detail.orientation === "landscape" })
          )}
        >
          <div class="DesignScreen">{props.children}</div>
        </ui-device>
      )}
    </Show>
  )
}

/****************
 * ### `<DesignToolbar>`
 * Design's one toolbar, across the top of the app pane (epic `editor` P52;  I390, T194):
 * what's the open view's own and what's another view are in different places, so you can tell them apart.
 * - Left to right:
 *   - the project's views as tabs, as the code's file tabs are, the open one chosen (`Design.projectViews`):
 *     a click shows that view, opening its file;  every view of a file its own tab, `Card.spell`'s card and card
 *     image (T132);  then a site's pages, a line between
 *   - the open view's bits as pills:  its drawings, Front and Back, then its property editor while it has one
 *   - One | Gallery, pills of their own (Q62);  then Add Sample, only while the gallery shows (T192)
 *   - at the right, the size Design draws at, in a menu (`<DesignSizeMenu>`)
 * - Too many tabs for the row:  they scroll, as the file tabs do (its `<ui-toolbar>`'s `scroll-only`).
 * - A bit picked while the gallery shows shows One;  the gallery picked while the property editor shows,
 *   the view's first drawing:  the gallery draws each sample whole.
 * - Add Sample asks for a name, then adds a sample of what `addable()` is (`DesignSamples.save()`):
 *   the selected one's settings, else a new one's;  one step of the editor's history, so Undo takes it back.
 *   `onAdded` is told its name, once written, so the gallery chooses it.
 * - A pane's one bar, the file tabs' own look (`FileTabs.css`).
 * - Drawn here, in Solid, beside the stage:  not in the editor's own Spell as the file tabs are, as nothing else
 *   draws it.
 * - The editor's own (`EDITOR_OWN`):  none of the Inspector's parts, so a click picks, inspecting or not.
 ****************/
function DesignToolbar(props: {
  picked: DesignBit | undefined
  hasEditor: boolean
  showsView: boolean
  isGallery: boolean
  addable: () => object | undefined
  onAdded: (name: string) => void
}): JSX.Element {
  // the open view's bits:  its drawings, then its property editor
  const bits = createMemo((): DesignBit[] => {
    const view = Design.view
    const drawings = Design.drawings
    if (!view || !drawings.length || !props.hasEditor) return drawings
    const label = appTexts.text("designPropertyEditor")
    return [...drawings, { ...EDITOR_BIT, label, name: view.classNames[0] }]
  })
  const pickBit = (bit: DesignBit) => {
    if (Design.showing === "gallery") Design.setShowing("one")
    Design.pick(bit)
  }
  const showAs = (showing: DesignShowing) => {
    const first = Design.drawings[0]
    if (showing === "gallery" && props.picked?.kind === "editor" && first) Design.pick(first)
    Design.setShowing(showing)
  }
  // narrow, beside the code and the Inspector:  Add Sample its icon alone, the size its icon (`Design.css`)
  let bar: HTMLDivElement | undefined
  const [isNarrow, setNarrow] = createSignal(false)
  onSettled(() => {
    const watcher = new ResizeObserver(([entry]) => setNarrow(!!entry && entry.contentRect.width < NARROW_BAR))
    watcher.observe(bar!)
    return () => watcher.disconnect()
  })
  // the chosen tab in view, as a file's tab is:  a toolbar follows its chosen item only while it puts some away
  let tabRow: HTMLElement | undefined
  createEffect(
    () => Design.chosenTab,
    (key) => {
      if (!key) return
      requestAnimationFrame(() => {
        const tab = tabRow?.querySelector(`.DesignTab[data-bit="${CSS.escape(key)}"]`) as E.DOMElement | null
        const box = (tab?.component as UIItem | undefined)?.focusTarget
        box?.scrollIntoView({ block: "nearest", inline: "nearest" })
      })
    }
  )
  const add = async () => {
    const view = Design.view
    const path = editor.file?.path
    const thing = props.addable()
    if (!view || !path || !thing) return
    const name = await editor.prompt({
      header: appTexts.text("designAddSample"),
      message: appTexts.text("designSampleNameAsk"),
      defaultValue: (thing as { name?: unknown }).name?.toString() ?? ""
    })
    if (!name?.trim()) return
    await DesignSamples.save(view, path, thing, name.trim())
    props.onAdded(name.trim())
  }
  return (
    <div
      class={["DesignBar", { narrow: isNarrow() }]}
      ref={(element: HTMLDivElement) => (bar = element)}
      {...{ [EDITOR_OWN]: "" }}
    >
      <ui-panel appearance="pane" label={appTexts.text("designBarLabel")}>
        <div slot="actions" class="DesignBarRow">
          <ui-toolbar
            class="DesignTabs"
            appearance="segmented link header"
            tabs=""
            shrinkable=""
            scroll-only=""
            label={appTexts.text("designViews")}
            data-tour="design views"
            ref={(row: HTMLElement) => (tabRow = row)}
          >
            <For each={Design.projectViews} keyed={(bit) => bit.key}>
              {(bit) => <DesignTab bit={bit()} icon={THING_ICON} />}
            </For>
            <Show when={Design.pages.length}>
              <ui-item kind="divider" />
              <For each={Design.pages} keyed={(bit) => bit.key}>
                {(bit) => <DesignTab bit={bit()} icon={PAGE_ICON} />}
              </For>
            </Show>
          </ui-toolbar>
          <Show when={props.showsView && bits().length}>
            <ui-menu
              appearance="segmented"
              size="small"
              shrinkable=""
              class="DesignBits"
              data-tour="design drawings"
              aria-label={appTexts.text("designDrawingsLabel")}
            >
              <For each={bits()} keyed={(bit) => bit.key}>
                {(bit) => (
                  <ui-item
                    class="DesignBit"
                    data-bit={bit().key}
                    selected={props.picked?.key === bit().key}
                    title={bit().written}
                    onClick={() => pickBit(bit())}
                  >
                    {bit().label}
                  </ui-item>
                )}
              </For>
            </ui-menu>
          </Show>
          <Show when={props.showsView}>
            <ui-menu
              appearance="segmented"
              size="small"
              class="DesignShowing"
              data-tour="one or gallery"
              aria-label={appTexts.text("designShowingLabel")}
            >
              <ui-item selected={!props.isGallery} onClick={() => showAs("one")}>
                {appTexts.text("designOne")}
              </ui-item>
              <ui-item selected={props.isGallery} onClick={() => showAs("gallery")}>
                {appTexts.text("designGallery")}
              </ui-item>
            </ui-menu>
            <Show when={props.isGallery}>
              <ui-button
                size="small"
                padding="compact"
                appearance="basic"
                icon={ADD_SAMPLE_ICON}
                class="DesignAddSample"
                data-tour="add sample"
                aria-label={appTexts.text("designAddSample")}
                title={appTexts.text("designAddSampleTip")}
                onClick={() => void add().catch(editor.showError)}
              >
                {isNarrow() ? undefined : appTexts.text("designAddSample")}
              </ui-button>
            </Show>
          </Show>
          <DesignSizeMenu />
        </div>
      </ui-panel>
    </div>
  )
}

/** One tab of Design's toolbar:  a view, or a site's page;  a click shows it (`Design.pick()`). */
function DesignTab(props: { bit: DesignBit; icon: string }): JSX.Element {
  return (
    <ui-item
      class="DesignTab"
      data-bit={props.bit.key}
      icon={props.icon}
      selected={Design.chosenTab === props.bit.key}
      onClick={() => Design.pick(props.bit)}
    >
      {props.bit.label}
    </ui-item>
  )
}

/** Narrower than this, px, Design's toolbar shows Add Sample's icon alone, and the size's (`.narrow`). */
const NARROW_BAR = 640

/** A site's page's icon, as its tab shows it. */
const PAGE_ICON = "file alternate outline"

/** Add Sample's icon. */
const ADD_SAMPLE_ICON = "plus"

/****************
 * ### `<DesignSizeMenu>`
 * At the right of Design's toolbar:  the size Design draws at (Q65 C), remembered for the file, in a menu.
 * - Its button says the size picked, with its icon:  Fit, Phone, Tablet, Desktop, or the width typed.
 * - Its menu:  Fit, Phone, Tablet, Desktop;  a device's Rotate is its own, in its bottom edge.
 * - Then, at its foot, a width of your own, px, to see where a layout changes:  drawn to fit, at that width.
 * - A site's page:  the app itself, at that width.
 * - A `<ui-popup>` the button opens (`open-on="click"`):  Escape or a click outside closes it, as a pick does.
 ****************/
function DesignSizeMenu(): JSX.Element {
  let popup: HTMLElement | undefined
  const picked = () => SIZE_ROWS.find((row) => row.device === Design.size.device) ?? SIZE_ROWS[0]
  const typed = () => (Design.size.device === "fit" ? Design.size.width : undefined)
  const pick = (device: DesignSize["device"]) => {
    Design.setSize(device === "fit" ? FIT : { device })
    // shown or hidden is one fact (`hidden` is `visible` turned round):  the menu closes
    if (popup) popup.hidden = true
  }
  return (
    <>
      <ui-button
        id={SIZE_BUTTON_ID}
        size="small"
        padding="compact"
        appearance="basic"
        icon={picked().icon}
        class="DesignSizeButton"
        data-tour="design size"
        title={appTexts.text("designSizeTip")}
      >
        <span class="DesignSizeWords">
          {typed() ? appTexts.text("designWidthPx", { width: typed()! }) : appTexts.text(picked().text)}
        </span>
        <ui-icon name={CARET_ICON} class="DesignSizeCaret" />
      </ui-button>
      <ui-popup
        for={SIZE_BUTTON_ID}
        open-on="click"
        position="bottom right"
        class="BarMenuPopup DesignSizePopup"
        aria-label={appTexts.text("designSizeLabel")}
        ref={(element: HTMLElement) => (popup = element)}
        {...{ [EDITOR_OWN]: "" }}
      >
        <ui-menu
          direction="vertical"
          size="small"
          interactive=""
          ticks=""
          icon-column=""
          class="DesignSizeMenu BarMenuItems"
          aria-label={appTexts.text("designSizeLabel")}
        >
          <For each={SIZE_ROWS}>
            {(row) => (
              <ui-item
                icon={row.icon}
                data-size={row.device}
                selected={Design.size.device === row.device && !typed()}
                onClick={() => pick(row.device)}
              >
                {appTexts.text(row.text)}
              </ui-item>
            )}
          </For>
        </ui-menu>
        <ui-input
          type="number"
          size="small"
          fluid=""
          labeled="right"
          label="px"
          min="120"
          max="4000"
          class="DesignWidthField"
          placeholder={appTexts.text("designWidth")}
          aria-label={appTexts.text("designWidth")}
          title={appTexts.text("designWidthTip")}
          value={typed() ? String(typed()) : ""}
          ref={on<{ value: string }>("ui-changed", (event) => {
            const width = Math.round(Number(event.detail.value))
            Design.setSize(width >= MIN_WIDTH ? { device: "fit", width } : FIT)
          })}
        />
      </ui-popup>
    </>
  )
}

/** The size menu's rows:  each device, its icon (Fomantic's) and its name's text key. */
const SIZE_ROWS = [
  { device: "fit", icon: "expand", text: "designSizeFit" },
  { device: "phone", icon: "mobile alternate", text: "designSizePhone" },
  { device: "tablet", icon: "tablet alternate", text: "designSizeTablet" },
  { device: "desktop", icon: "desktop", text: "designSizeDesktop" }
] as const

/** The size menu's button's `id`, which its popup opens from. */
const SIZE_BUTTON_ID = "DesignSizeButton"

/** The size button's caret, after its words. */
const CARET_ICON = "dropdown"

/** The narrowest width typed that's taken, px:  less goes back to fitting the pane. */
const MIN_WIDTH = 120

/****************
 * ### `<DesignGallery>`
 * The view's samples side by side (P38, Q61, Q62), each drawn on its own, its name under it.
 * - A click on one selects it, for the Inspector to change, and one drawing shows it too (`onChosen`).
 * - A saved one's right-click menu:  Rename…, Delete, each one step of the editor's history.
 * - Each is a new thing made with its settings, never one in the app;  drawn again when the program runs again.
 ****************/
function DesignGallery(props: {
  samples: readonly Sample[]
  Class: ViewClass
  chosen: string | undefined
  onChosen: (name: string) => void
}): JSX.Element {
  const [menu, setMenu] = createSignal<{ x: number; y: number; sample: Sample }>()
  // the sample the menu is for, kept as it closes:  a row chosen closes the menu before its click runs
  let menuSample: Sample | undefined
  return (
    <div class="DesignGallery">
      <For each={props.samples} keyed={(sample) => `${sample.name}:${JSON.stringify(sample.settings)}`}>
        {(sample) => {
          const element = createMemo(() => {
            void editor.programRuns
            const core = runtimeCore()
            if (!core) return undefined
            const made = untrack(() => core.drawThing(new props.Class(sample().settings))) as unknown as Element | null
            made?.setAttribute(DESIGNED, "")
            return made ?? undefined
          })
          const choose = () => {
            const drawnSample = element()
            if (drawnSample) Inspector.select(drawnSample)
            props.onChosen(sample().name)
          }
          return (
            <figure
              class={["DesignSample", { chosen: props.chosen === sample().name }]}
              data-sample={sample().name}
              onClick={choose}
              onContextMenu={(event: MouseEvent) => {
                if (sample().line === undefined) return
                event.preventDefault()
                menuSample = sample()
                setMenu({ x: event.clientX, y: event.clientY, sample: sample() })
              }}
            >
              <div class="DesignSampleDrawing">
                <FitInside>{element()}</FitInside>
              </div>
              <figcaption {...{ [EDITOR_OWN]: "" }}>{sample().name}</figcaption>
            </figure>
          )
        }}
      </For>
      {/* the editor's own:  the Inspector never takes a click on its rows for a part */}
      <Show when={menu()}>
        {(open) => (
          <div class="DesignSampleMenu" {...{ [EDITOR_OWN]: "" }}>
            <MenuPopup at={open()} label={open().sample.name} onClose={() => setMenu(undefined)}>
              <ui-item icon="pencil" onClick={() => menuSample && void renameSample(menuSample)}>
                {appTexts.text("designRenameSample")}
              </ui-item>
              <ui-item icon="trash alternate outline" onClick={() => menuSample && deleteSample(menuSample)}>
                {appTexts.text("designDeleteSample")}
              </ui-item>
            </MenuPopup>
          </div>
        )}
      </Show>
    </div>
  )
}

/** Ask for `sample`'s new name, then rename it.  NEVER throws:  a failure shows in the error banner. */
async function renameSample(sample: Sample): Promise<void> {
  try {
    const path = editor.file?.path
    const name = await editor.prompt({
      header: appTexts.text("designRenameSample"),
      message: appTexts.text("designSampleNameAsk"),
      defaultValue: sample.name
    })
    if (path && name?.trim() && name.trim() !== sample.name) DesignSamples.rename(path, sample, name.trim())
  } catch (error) {
    editor.showError(error)
  }
}

/** Delete `sample`:  Undo brings it back. */
function deleteSample(sample: Sample): void {
  const path = editor.file?.path
  if (path) DesignSamples.remove(path, sample)
}

/**
 * The address to show a page at:  its own, each value it takes filled with `1`, its first record's in most places.
 * - `/films/:film` => `/films/1`
 */
function addressToShow(address: string): string {
  return address.replace(/:[^/]+/g, "1")
}

/**
 * A thing of `Class` for Design to draw:  a new one, made with `settings` (a sample's), else with the settings of the
 * one selected in the app, else its starting values;  put in nothing, so the game never sees it.
 * - `side`:  a two sided view's, `front` face up, `back` face down.
 */
function thingFor(Class: ViewClass, side: string | undefined, settings?: Record<string, unknown>): object {
  const selected = settings ? undefined : selectedOf(Class)
  const made = { ...(settings ?? (selected ? settingsOf(selected) : {})) }
  if (side === "front") made.direction = "up"
  else if (side === "back") made.direction = "down"
  return new Class(made)
}

/** `thing`'s settings, each of its own keys and its value:  `{ rank: "queen", suit: "spades", direction: "down" }`. */
function settingsOf(thing: object): Record<string, unknown> {
  const keys = (thing as { keys?: () => string[] }).keys?.() ?? []
  return Object.fromEntries(keys.map((key) => [key, (thing as Record<string, unknown>)[key]]))
}

/****************
 * ### `<FitInside>`
 * What it holds, scaled up to fit the box it's in, never smaller than it is:  a card one letter high drawn large.
 * - Measured as it's drawn and each time it or its box changes size.
 * - A CSS `scale`, not `zoom`:  with `zoom`, the Inspector's ants round a turned card were drawn half size in its
 *   corner;  a drop finds the parts under the pointer either way.
 * - Marked `SCALED_UP`, so the ants are a box of their own, not a ring the scale would thicken.
 ****************/
function FitInside(props: { children: JSX.Element }): JSX.Element {
  let box: HTMLDivElement | undefined
  let content: HTMLDivElement | undefined
  onSettled(() => {
    let frame = 0
    const fit = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!box || !content) return
        // its own size, as laid out:  a transform leaves it as it was
        const width = content.offsetWidth
        const height = content.offsetHeight
        if (!width || !height) return
        const room = box.getBoundingClientRect()
        const fits = Math.min((room.width - FIT_MARGIN) / width, (room.height - FIT_MARGIN) / height)
        const scale = Math.max(1, Math.min(MAX_SCALE, Math.floor(fits * 4) / 4))
        content.style.scale = String(scale)
      })
    }
    const watcher = new ResizeObserver(fit)
    watcher.observe(box!)
    watcher.observe(content!)
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
    }
  })
  return (
    <div class="DesignFit" ref={(element: HTMLDivElement) => (box = element)}>
      <div class="DesignFitContent" {...{ [SCALED_UP]: "" }} ref={(element: HTMLDivElement) => (content = element)}>
        {props.children}
      </div>
    </div>
  )
}

/** The room `<FitInside>` leaves round what it holds, px. */
const FIT_MARGIN = 64

/** The most `<FitInside>` scales up. */
const MAX_SCALE = 12
