import { Show, createSignal } from "solid-js"
import type { JSX } from "@solidjs/web"

import { setDebugGlobal } from "spell/util"
import { SP } from "spell/parser/spell"
import { editor } from "spell/app/app/editor"
import { editorPrefs } from "spell/app/app/editorPrefs"
import { SiteEdits, type SitePart } from "spell/app/app/pages/SiteEdits"
import { SiteWrites } from "spell/app/app/pages/SiteWrites"
import { appTexts } from "spell/app/app/ui/AppTexts"
import { DesignDrawings } from "./DesignDrawings"
import { Palette, type OwnView } from "./Palette"
import { LazyPiece } from "./LazyPiece"

/****************
 * ### `Design`
 * The editor's Design mode (epic `editor` P37;  Q58, Q59, Q60, Q63, Q64):  pick a bit of a view, or a site's page,
 * and see it large on its own, to drag parts into it.
 * - Its tab is in the top bar, Run | Edit | Design | Site;  its address `/design/<file>` (`editor.isDesigning`).
 * - What can be designed is in one toolbar across the top of the app pane (`<DesignStage>`;  epic `editor` P52):
 *   - the project's views as tabs (`projectViews`), the open one chosen;  every view of a file its own tab,
 *     `Card.spell`'s card and card image (T132);  then a site's pages, each opening its own file here
 *   - the open view's bits as pills:  each `to draw ...` of it (`to draw its front`, `to draw its back`),
 *     then its property editor, when it has one (`Card.editor.spell`)
 * - What it shows first (Q63):  the bit the code's cursor is in;  else the one last picked for the view;
 *   else the view's first drawing.
 * - The view and the bit picked are remembered for each file, so a file of two views opens on the one picked last.
 * - Plain state here;  `<DesignStage>` draws it in the app pane.
 *   - It's in `DesignView.tsx`, loaded the first time Design shows (`Design.views`, a `LazyPiece`):
 *     `Design.canShow`, which the top bar reads, stays here, in the editor's first load.
 * - It took the place of Card alone (`ViewAlone`, epic `editor` P35, T116), which showed the card itself when
 *   Owen wanted its property editor.
 ****************/
export class Design {
  /** What draws Design, loaded the first time it shows:  see `LazyPiece`. */
  static views = new LazyPiece(() => import("./DesignView"), "waitDesign")

  /** Is the editor page in Design (reactive)? */
  static get isShowing(): boolean {
    return editor.isDesigning && editor.projectPage === "editor"
  }

  /** Has the project something to design (reactive):  a view of its own, or a site's pages?  Its tab shows then. */
  static get canShow(): boolean {
    return Palette.ownViews.length > 0 || !!SiteWrites.siteFile()
  }

  /** Show `path` (default:  the open file) in Design. */
  static show(path?: string): void {
    Design.views.loadSoon()
    editor.showEditor(path, undefined, "design")
  }

  /**
   * Show site page `name` in Design, its own file open, so the app draws it (Q64 A):  Site's page form's Design.
   * - NEVER throws:  a page no file declares yet opens as Site's Open in Edit does, making its file.
   */
  static showPage(name: string): void {
    const file = SiteWrites.declaringFile(name)
    if (!file) return void SiteWrites.openPart(name).catch(editor.showError)
    rememberTab(file.path, `${PAGE_PREFIX}${name}`)
    Design.show(file.path)
  }

  /**
   * The view of the open file Design shows (reactive):  the one picked for the file (T132);
   * else the one named like the file (`Card.spell`'s card), else its first.
   * - `undefined` for a file that writes none, or off the editor page.
   */
  static get view(): OwnView | undefined {
    const file = editor.file
    if (!file || editor.projectPage !== "editor") return undefined
    const own = Design.viewsIn(file.path)
    const picked = tabs()[file.path]
    const named = (file.path.split("/").at(-1) ?? "").split(".")[0]!.toLowerCase()
    return (
      own.find((view) => `${VIEW_PREFIX}${view.classNames[0]}` === picked) ??
      own.find((view) => view.classNames[0]!.toLowerCase() === named) ??
      own[0]
    )
  }

  /** The views written in the file at `path`, in the order the project lists them (reactive). */
  static viewsIn(path: string): OwnView[] {
    const name = path.split("/").at(-1) ?? ""
    return Palette.ownViews.filter((view) => view.file === name)
  }

  /**
   * The project's views, each a tab of Design's toolbar (reactive):  every view of a file its own,
   * `Card.spell`'s card and card image (T132).
   */
  static get projectViews(): DesignBit[] {
    return Palette.ownViews.map((view) => ({
      kind: "view",
      key: `${VIEW_PREFIX}${view.classNames[0]}`,
      label: view.name,
      name: view.classNames[0]
    }))
  }

  /** The tab chosen in Design's toolbar (reactive):  the page picked, else the open view's;  none for neither. */
  static get chosenTab(): string | undefined {
    const picked = Design.picked
    if (picked?.kind === "page") return picked.key
    const view = Design.view
    return view && `${VIEW_PREFIX}${view.classNames[0]}`
  }

  /** The open view's drawings, each `to draw ...` of its type in its file, in order (reactive). */
  static get drawings(): DesignBit[] {
    const view = Design.view
    const file = editor.file
    return view && file ? Design.drawingsOf(file, view) : []
  }

  /** `view`'s drawings in `file`, each `to draw ...` of its type, in order (reactive). */
  static drawingsOf(file: SP.AnySpellFile, view: OwnView): DesignBit[] {
    const language = file instanceof SP.SpellFile ? file.language : SP.Language.default
    return DesignDrawings.in(file.contents ?? "", view, language, appTexts.text("designDrawing"))
  }

  /** The site's pages, in its order (reactive):  none for a project that isn't a site. */
  static get pages(): DesignBit[] {
    const parts = SiteWrites.parts() ?? []
    return SiteEdits.allParts(parts)
      .filter((part) => part.kind === "page")
      .map((part) => ({
        kind: "page",
        key: `${PAGE_PREFIX}${part.name}`,
        label: pageTitleOf(part),
        name: part.name,
        address: part.address
      }))
  }

  /**
   * The bit showing (reactive), as Q63 says:  the one picked for the open view, which the code's cursor picks as it
   * moves into a drawing;  else the view's first drawing.
   * - A page picked for the file (`showPage()`);  a site's page file:  its page.
   * - `editor` (its property editor) is picked only while the view has one (`<DesignStage>` knows).
   */
  static get picked(): DesignBit | undefined {
    const path = editor.file?.path
    if (!path) return undefined
    // a page picked, in a file that writes a view too:  the site's file, say
    const tab = tabs()[path]
    const page = tab?.startsWith(PAGE_PREFIX) ? Design.pages.find((each) => each.key === tab) : undefined
    if (page) return page
    const drawings = Design.drawings
    const view = Design.view
    const key = view && drawingKeys()[drawingPlace(path, view.classNames[0]!)]
    if (key === EDITOR_KEY && drawings.length) return EDITOR_BIT
    const found = drawings.find((bit) => bit.key === key) ?? drawings[0]
    if (found) return found
    return Design.pages.find((each) => SiteWrites.declaringFile(each.name!)?.path === path)
  }

  /**
   * The drawing the code's cursor is in, in the open file, and its view (reactive):  `undefined` while it's in none.
   * - Any view of the file's:  the cursor in card image's `to draw it` picks card image (T132).
   * - Lines from 0, as `editor.followed` has them.
   */
  static get atCursor(): { view: OwnView; bit: DesignBit } | undefined {
    const followed = editor.followed
    const file = editor.file
    if (!followed || !(file instanceof SP.SpellFile)) return undefined
    if (followed.path !== SP.SpellProject.sourceNameOf(file.path)) return undefined
    for (const view of Design.viewsIn(file.path)) {
      const bit = Design.drawingsOf(file, view).find(
        ({ lines }) => lines && followed.line >= lines.start && followed.line <= lines.end
      )
      if (bit) return { view, bit }
    }
    return undefined
  }

  /**
   * Show `bit`:
   * - a drawing of a view of the open file, or its property editor:  remembered for that view, which shows
   *   (the view by the bit's `name`, else the open one)
   * - a view:  `pickView()`;  a page:  `showPage()`
   */
  static pick(bit: DesignBit): void {
    if (bit.kind === "page") return Design.showPage(bit.name!)
    if (bit.kind === "view") return Design.pickView(bit.name!)
    const path = editor.file?.path
    const typeName = bit.name ?? Design.view?.classNames[0]
    if (!path || !typeName) return
    rememberTab(path, `${VIEW_PREFIX}${typeName}`)
    rememberDrawing(drawingPlace(path, typeName), bit.key)
  }

  /** Show view `typeName` (`CardImage`), remembered for its file:  its file opens here when it isn't the open one. */
  static pickView(typeName: string): void {
    const path = fileOfView(typeName)
    if (!path) return
    rememberTab(path, `${VIEW_PREFIX}${typeName}`)
    if (path !== editor.file?.path || !Design.isShowing) Design.show(path)
  }

  /** How the open file's view shows (reactive):  one drawing, or its gallery of samples (P38);  remembered for the file. */
  static get showing(): DesignShowing {
    const path = editor.file?.path
    return (path && showingByFile()[path]) || "one"
  }

  /** Show the open file's view as one drawing, or its gallery;  remembered for the file. */
  static setShowing(showing: DesignShowing): void {
    const path = editor.file?.path
    if (!path) return
    const next = { ...showingByFile(), [path]: showing }
    setShowingByFile(next)
    editorPrefs.set(SHOWING_PREF, next)
  }

  /** The size Design draws at (reactive, Q65 C):  to fit the pane, a device's, or a width typed;  remembered per file. */
  static get size(): DesignSize {
    const path = editor.file?.path
    return (path && sizeByFile()[path]) || FIT
  }

  /** Draw at `size`;  remembered for the open file. */
  static setSize(size: DesignSize): void {
    const path = editor.file?.path
    if (!path) return
    const next = { ...sizeByFile(), [path]: size }
    setSizeByFile(next)
    editorPrefs.set(SIZE_PREF, next)
  }

  /** The width `size` draws at, px:  a device's, turned on its side or not, or the width typed;  none to fit. */
  static widthOf(size: DesignSize): number | undefined {
    if (size.device === "fit") return size.width
    const { width, height } = DEVICE_SIZES[size.device]
    return size.isLandscape ? height : width
  }
}

setDebugGlobal({ Design })

/** One bit Design can show:  a tab or a pill of its toolbar. */
export type DesignBit = {
  /**
   * What it is:
   * - `drawing`:  one `to draw ...` of the open view
   * - `editor`:  the view's property editor
   * - `page`:  a site's page, drawn by the app
   * - `view`:  one of the project's views, a tab:  picking it shows it, opening its file
   */
  kind: "drawing" | "editor" | "page" | "view"
  /** Who it is, the same each time, remembered for its file:  `drawing:to draw its front`, `editor`, `page:films page`. */
  key: string
  /** What its tab or pill says:  `Front`, `Property editor`, `Films`. */
  label: string
  /** A drawing:  its line as written, `to draw its front`, its pill's tooltip. */
  written?: string
  /** A drawing:  its lines in its file, from 0, its first line and its last. */
  lines?: { start: number; end: number }
  /** A drawing of a two sided view's side:  `front` turns it face up, `back` face down. */
  side?: string
  /** A page's name (`films page`);  a view's type (`Card`), and a drawing's or a property editor's, its view's. */
  name?: string
  /** A page's address in its site:  `/films/:film`. */
  address?: string
}

/** How Design shows a view:  one drawing, or its gallery of samples side by side (Q62:  "Gallery"). */
export type DesignShowing = "one" | "gallery"

/**
 * The size Design draws at (Q65 C):
 * - `device`:  `fit`, as large as the pane holds;  or a phone's, a tablet's, a desktop's, in Spell UI's `<ui-device>`
 * - `isLandscape`:  a device turned on its side, by its own Rotate
 * - `width`:  with `fit`, a width of your own, px, to see where a layout changes;  none:  the pane's
 */
export type DesignSize = {
  device: "fit" | "phone" | "tablet" | "desktop"
  isLandscape?: boolean
  width?: number
}

/** Drawn to fit the pane, the size Design starts at. */
export const FIT: DesignSize = { device: "fit" }

/** Each device's screen, upright, px:  `<ui-device>`'s own. */
const DEVICE_SIZES = {
  phone: { width: 390, height: 844 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1280, height: 800 }
} as const

/** The prefs remembering, for each file by its path, how its view shows and at what size. */
const SHOWING_PREF = "designShowing"
const SIZE_PREF = "designSize"
editorPrefs.declare(SHOWING_PREF, { type: "object", default: {} })
editorPrefs.declare(SIZE_PREF, { type: "object", default: {} })
const [showingByFile, setShowingByFile] = createSignal<Readonly<Record<string, DesignShowing>>>(
  (editorPrefs.get(SHOWING_PREF) as Record<string, DesignShowing> | undefined) ?? {}
)
const [sizeByFile, setSizeByFile] = createSignal<Readonly<Record<string, DesignSize>>>(
  (editorPrefs.get(SIZE_PREF) as Record<string, DesignSize> | undefined) ?? {}
)

/** The sample last picked in the gallery, by its name:  one drawing shows it too.  Forgotten with its file. */
export const [chosenSample, setChosenSample] = createSignal<{ path: string; name: string }>()

/** The property editor's key and row. */
const EDITOR_KEY = "editor"
export const EDITOR_BIT: DesignBit = { kind: "editor", key: EDITOR_KEY, label: "" }

/** What a view's tab key starts with, before its type's name:  `view:CardImage`. */
const VIEW_PREFIX = "view:"

/** What a page's tab key starts with, before its name:  `page:films page`. */
const PAGE_PREFIX = "page:"

/**
 * The prefs remembering what's picked:
 * - `designTab`:  each file's tab, by its path, a view's or a page's key:  `{ ".../Card.spell": "view:CardImage" }`
 * - `designDrawing`:  each view's bit, by its file's path and its type:  `{ ".../Card.spell#Card": "editor" }`
 */
const TAB_PREF = "designTab"
const DRAWING_PREF = "designDrawing"
editorPrefs.declare(TAB_PREF, { type: "object", default: {} })
editorPrefs.declare(DRAWING_PREF, { type: "object", default: {} })
// the bit picked for each file, before a file's views were each their own (epic `editor` P52, T132);
// Card alone's, from epic `editor` P35:  both gone
editorPrefs.forget("designPicked")
editorPrefs.forget("viewAlone")

/** Each file's tab (`TAB_PREF`), and each view's bit (`DRAWING_PREF`). */
const [tabs, setTabs] = createSignal<Readonly<Record<string, string>>>(
  (editorPrefs.get(TAB_PREF) as Record<string, string> | undefined) ?? {}
)
const [drawingKeys, setDrawingKeys] = createSignal<Readonly<Record<string, string>>>(
  (editorPrefs.get(DRAWING_PREF) as Record<string, string> | undefined) ?? {}
)

/** Remember `key`, a view's or a page's, as the tab of the file at `path`. */
function rememberTab(path: string, key: string): void {
  const next = { ...tabs(), [path]: key }
  setTabs(next)
  editorPrefs.set(TAB_PREF, next)
}

/** Remember `key` as the bit picked at `place` (`drawingPlace()`). */
function rememberDrawing(place: string, key: string): void {
  const next = { ...drawingKeys(), [place]: key }
  setDrawingKeys(next)
  editorPrefs.set(DRAWING_PREF, next)
}

/** Where a view's bit is remembered:  its file's path and its type's name, `.../Card.spell#Card`. */
function drawingPlace(path: string, typeName: string): string {
  return `${path}#${typeName}`
}

/** The file `view` (a type's name) is written in, by its path in the project. */
function fileOfView(typeName: string): string | undefined {
  const view = Palette.ownViews.find((each) => each.classNames[0] === typeName)
  const project = editor.project
  return view && project?.files.find((file) => file.path.split("/").at(-1) === view.file)?.path
}

/** A page's row:  its title, else its name. */
function pageTitleOf(part: SitePart): string {
  return part.title ?? part.name
}

/** The built-in a view with a front and a back extends. */
export const TWO_SIDED = "TwoSidedView"

/** What draws Design, loaded on first use:  see `DesignView.tsx`. */
const DesignStageDrawn = Design.views.view("DesignStage")

/**
 * Design, in the app pane, while it shows:  `<DesignStage>`, from `DesignView.tsx`, loaded the first time.
 * - `program`:  the app's own drawing, hidden while a view's bit shows.
 */
export function DesignStage(props: { program: () => HTMLElement | undefined }): JSX.Element {
  return (
    <Show when={Design.isShowing}>
      <DesignStageDrawn program={props.program} />
    </Show>
  )
}
