/**
 * Drawing with Solid:  what compiled spell's `draw` statements call -- `drawThing()`, `drawItems()`, `@drawn` --
 * and mounting an app (`mountApp()`).
 * - Compiled JSX is Solid's own `h()`, exported here as core's `h`, as a person writing Solid without JSX would:
 *   `h("span", { class: "suit" }, () => this.shortSuit)`.
 *   - Every value that can change is written as a function.
 *     Solid calls it, and again when what it read changes, updating only that node:  nothing redraws a whole board.
 *   - Since epic `output-targets` P20.
 *     Before it, compiled spell called `core.element()`:  gone since P22, with every example recompiled.
 * - Each drawn thing sits in its own error boundary (`drawInBoundary()`, on Solid's `<Errored>`):
 *   when its `draw()` throws, it shows a small stand-in, and the rest keeps drawing.
 *   ONE boundary, for both targets:
 *   - compiled JavaScript draws a thing with `core.drawThing(card)`, which puts its `draw()` in the boundary
 *   - compiled TypeScript (and hand-written code) writes `@drawn draw() { ... }`, which puts it there itself:
 *     it draws a child with `core.drawThing(card)` too, which calls a `@drawn` `draw()` straight
 *     (a bare `{card.draw()}` would skip a view's element -- epic `spanish` J100)
 *   - `h()` returns a THUNK, a function that makes the element:  the boundary makes it, once (`madeOnce()`)
 * - Solid comes from the PAGE, never a copy of its own:
 *   `spell-runtime.js` imports `solid-js`, `@solidjs/web` and `@solidjs/h` from the page's one shared Solid,
 *   `spell-solid.js`.
 *   - Spell state reaches Solid through each tracker's own Solid signal, the page's Solid handed in by the host
 *     (`useSolid()`, `spell/util/reactive`).
 *   - Each live value, and each drawing, is guarded:  a write it makes to what it read never runs it again
 *     (`guardedDrawing()`).
 * - Part of `core`:  imported by `spell/parser/core`'s barrel for its side effect.
 */

import { createComponent, insert, render, spread, type JSX } from "@solidjs/web"
import {
  Errored,
  Reveal,
  createContext,
  createEffect,
  createMemo,
  createRoot,
  getOwner,
  onCleanup,
  runWithOwner,
  untrack,
  useContext
} from "solid-js"

import { Tracker, initialCaps } from "spell/util"
import { getProp, guardedDrawing, schemaOf, untrackReads } from "spell/util/reactive"
import { MOST_AT_ONCE, canDrawInWindows, drawnInWindow, rowAt } from "spell/element/drawnWindow"

import { core } from "./core"
import { defineCoreModule, type PartEdit, type SiteHost, type TabIcon } from "./core.types"
import type { ContextMenuItem, MenuItem } from "./acting"
import { List } from "./classes/List"
import { Thing } from "./classes/Thing"
import { declaredFieldNamed } from "./collection-other"
import { ViewableList } from "./classes/ViewableList"
import {
  SPELL_WINDOW,
  closeDialogOf,
  listenForTableEdits,
  listenForTableSearches,
  listenForTableSorts,
  listenForUndoKeys,
  shownIn
} from "./ui"
import { pageWaitingLoader, standInFor, waitingLoader } from "./waiting"
import { listenForGestures } from "./editorDriving"
import { H_THUNK, guardedH, isElementThunk, withElementListeners } from "./liveValues"

/**
 * Solid's own `h()`, what compiled JavaScript draws with:  `import { h } from "@spell/core"`.
 * - The SAME copy core draws with, so the boundary knows its thunks (`isElementThunk()`).
 * - Epic `output-targets` P20, Q57.
 * - One addition:  while an edit draws again (`drawAgain()`), a view's tag named by its id,
 *   `h("solitaire-stock-pile", { id: "stock" })` (`<stock-pile "stock" />`), is the element the page has for it,
 *   its props set again, rather than a new one (epic `editor` I182).
 *   - So a board drawn again keeps its piles, and the cards in them:  what `drawThing()`'s kept element does
 *     for `{draw the stock}`.
 *   - Only a tag with no children:  one the drawing fills is made afresh, as before.
 */
export const h = function h(...rawArgs: unknown[]) {
  const made = (guardedH as (...rawArgs: unknown[]) => () => Drawing)(...rawArgs)
  const tag = rawArgs[0]
  // its listeners by a ref, as `guardedH()` hands them, for the element kept below too
  const props = withElementListeners(tag, rawArgs[1])
  if (rawArgs.length !== 2 || typeof tag !== "string" || !tag.includes("-") || !H_THUNK) return made
  const id = (props as { id?: unknown } | null | undefined)?.id
  if (typeof id !== "string" || !id) return made
  const keeping = () => {
    const kept = keptElementWithId(tag, id)
    if (!kept) return made()
    untrack(() => spread(kept, props as Record<string, unknown>, true))
    return kept as unknown as Drawing
  }
  ;(keeping as unknown as Record<symbol, unknown>)[H_THUNK] = true
  return keeping
} as unknown as typeof guardedH

export { isElementThunk }

/** What a drawing is:  a Solid node, or anything Solid can put on the page (text, a list of them, nothing). */
export type Drawing = JSX.Element

/** Anything that can draw itself, e.g. a `Thing` or a `List`. */
export type CanDraw = {
  /** Returns its drawing -- compiled from `to draw (a card)`. */
  draw(): Drawing
}

/** `core`'s drawing methods, on Solid. */
export const drawingMethods = defineCoreModule({
  ////////////////
  // ## Drawing things
  ////////////////

  /**
   * `drawable` drawn -- `null` if it can't draw (no `draw()`).
   * - Compiles from `draw the card` -- see `rules/draw/DrawThing.ts`.
   *   Takes ANYTHING, as it checks:
   *   compiled spell draws what TypeScript can't type, e.g. the last card of a pile.
   * - A VIEW (`a card is a view`) is its element, e.g. `<solitaire-card>`, the card set as its
   *   `thing`:  it draws itself in there, with `drawOwn()`.  When the page can define it -- see `elementFor()`.
   *   - A viewable LIST's items are its element's children, e.g. `<game-pile>` holding `<game-card>`s,
   *     shown in its drawing's `<slot>` (spell's `<children/>`).
   *   - An APP's whole drawing is its element's children, e.g. `<solitaire-app>` holding its board:
   *     its class `drawsInItsChildren`, so the project's styles still reach it (epic `elemental-spell` Q62).
   *   - A PAGE's too:  its sections are its element's children (epic `notebook` P3),
   *     so the editor's docs frame and its "On this page" list reach them.
   * - Anything else:  its own drawing, here -- see `drawOwn()`.
   */
  drawThing(drawable?: unknown): Drawing | null {
    const thing = drawable as Partial<CanDraw> | undefined
    if (typeof thing?.draw !== "function") return null
    const tag = core.elementFor(thing)
    if (tag) {
      // a viewable list's items, or an app's whole drawing, are its element's children:  shown in its `<slot>`
      const children = drawsInItsChildren(thing)
        ? [() => core.drawOwn(thing)]
        : thing instanceof ViewableList
          ? [() => core.drawItems(thing)]
          : []
      // an edit drawing it again:  its own element, its children bound to this drawing (`drawAgain()`)
      const kept = keptElementFor(thing, tag)
      if (kept) {
        for (const child of children) insert(kept, child, undefined, [...kept.childNodes] as unknown as JSX.Element)
        return kept as unknown as Drawing
      }
      // made NOW:  the thing is a plain value, set once
      return (h(tag, { "prop:thing": thing }, ...children) as unknown as () => Drawing)()
    }
    return core.drawOwn(thing)
  },

  /**
   * A PART of `thing`'s drawing, `make`'s, which an edit can draw again alone (epic `notebook` P4).
   * - What each example on a page compiles to:  `core.drawPart(this, () => h("spell-example", ...))`.
   * - Drawn in a memo of its own, inside the drawing around it:
   *   so a page of 76 examples, one of them edited, draws that one again, not the page (`drawAgain()`'s `parts`).
   * - Otherwise just `make()`'s drawing:  the drawing around it drawn again draws it again too.
   *   - Except for an edit that keeps it (`drawAgain()`, epic `notebook` I6):
   *     then it hands back what it drew, for the drawing around it to put in its new place.
   * - Found again by its code, `make`'s text (`Function.toString()`), which is what an edit names.
   * - Held by its drawing's boundary, not by the drawing around it, so drawing that again needn't tear this down.
   * - In an error boundary of its own, the drawing's stand-in when it throws:  the rest of the drawing keeps working.
   * - No `thing` (a drawing outside a type):  never drawn alone.
   */
  drawPart(thing: unknown, make: () => Drawing): Drawing {
    if (collectingParts) {
      collectingParts.push(make)
      // a section:  the parts it holds are found through it
      if (make.toString().includes(DRAW_PART_CALL)) make()
      return null
    }
    const kept = thing ? takeKeptPart(thing as object, make) : undefined
    if (kept) {
      kept.make = make
      letGoOfPartWithThisDrawing(kept)
      return kept.drawing
    }
    const type = (thing as object | undefined)?.constructor?.name
    const part: DrawnPart = {
      thing: thing as object,
      type,
      make,
      again: new Tracker(),
      drawing: null,
      owner: partsOwner
    }
    // in a boundary of its own:  a part that throws while drawing is that part's problem (epic `notebook` I5)
    const draw = () =>
      createComponent(Errored, {
        fallback: (error: () => unknown) => drawingFailed((thing as object | undefined) ?? part, error()),
        get children() {
          return createMemo(
            // a write it makes to what it read never draws it again
            guardedDrawing(() => {
              part.again.track()
              // its boundary holds what it draws, even drawn again alone:  the parts inside it stay keepable
              return withPartsOwner(part.owner, () => madeOnce(part.make()))
            })
          ) as unknown as Drawing
        }
      }) as unknown as Drawing
    if (partsOwner) {
      runWithOwner(partsOwner, () =>
        createRoot((dispose) => {
          part.letGo = dispose
          part.drawing = draw()
        })
      )
    } else part.drawing = draw()
    if (type && thing) partsOfType(type).add(part)
    letGoOfPartWithThisDrawing(part)
    return part.drawing
  },

  /**
   * What a modal named by its quoted word draws (`<modal "edit card">`, epic `language` P64):
   * `draw(it)`, `it` the thing it was last shown with, `show "edit card" with the card` (`core.shownIn()`).
   * - Never shown with anything, `it` is `thing`, whose drawing it's in:  `<modal "you won">` draws as it always did.
   * - Drawn again when it's shown with something else;  otherwise once, as the rest of the drawing is.
   * - It draws the thing ITSELF, not a copy:  what's changed in it stays changed, whichever button closes it.
   * - Compiled from the modal's contents:  `core.drawShown("edit card", this, (it) => [...])`.
   */
  drawShown(name: string, thing: unknown, draw: (it: unknown) => Drawing): Drawing {
    return createMemo(() => {
      const shown = shownIn(name)
      // what it draws is its own, as a drawing's is:  only being shown with something else draws it again
      return untrack(() => untrackReads(() => madeOnce(draw(shown === undefined ? thing : shown))))
    }) as unknown as Drawing
  },

  /**
   * An if-chain inside markup, `<text><if it is done>✓<otherwise>{its title}</></text>`:  ONLY the branch whose
   * condition holds is drawn, and drawn again when another one comes to hold.
   * - `parts`:  each branch's condition, then its drawing;  a last drawing alone is the `<otherwise>`.
   *   - `core.drawIf(() => this.isDone, () => ["✓"], () => [() => this.title])`
   * - The first branch whose condition holds shows;  none, and no `<otherwise>`:  nothing.
   * - A branch that isn't the one draws nothing, so nothing it reads is asked for:  a place's read under it waits
   *   until it shows.
   * - A change that keeps the same branch keeps its drawing:  only a flip draws it again, and lets the old one go.
   * - A condition that waits makes the chain wait, ONE spinner in its place:  the writers put it in `drawWaiting()`.
   */
  drawIf(...parts: Array<() => unknown>): Drawing {
    // the program's conditions:  a write one makes to what it read never runs them again
    const shown = createMemo(
      guardedDrawing(() => {
        let at = 0
        for (; at + 1 < parts.length; at += 2) if (parts[at]!()) return at + 1
        return at < parts.length ? at : -1
      })
    )
    return createMemo(() => {
      const at = shown()
      if (at < 0) return null
      // what it draws is its own, as a drawing's is:  only a flip draws it again
      return untrack(() => untrackReads(() => madeOnce(parts[at]!() as Drawing)))
    }) as unknown as Drawing
  },

  /**
   * A button for ONE of the program's actions, `name` (`autoPlay`), on `thing` or up its chain (`core.actionOf()`):
   * what `<action "auto play"/>` draws (epic `language`, Owen 2026-11-13).
   * - A `<ui-button>`, which the action gives, LIVE, as a menu's item reads it:
   *   - its text, the action's title (`Undo Turn Card`);  `children`, when the tag has any, instead
   *   - its icon
   *   - its tooltip, the title and its key, `Auto Play (A)`, `Undo (⌘Z)` on a Mac, `Undo (Ctrl+Z)` elsewhere:
   *     only for an action with a key;  the page says which (`core.input.isMac`)
   *   - disabled while the action isn't enabled
   * - A click runs it through the core, as a menu item's does (`core.runAction()`):  one at a time, one undo step.
   * - `props`:  the tag's other attributes, each winning over what the action gives
   *   (`<action "restart the game" icon="refresh"/>`), plus the tag's own:
   *   - `title`:  its text, over the action's title, on a button and a menu's row alike
   *     (`<action "restart the game" title="Restart"/>`;  Owen, 2026-11-14)
   *   - `icon-only`:  no text, its title its name for a screen reader and its tooltip (`aria-label`)
   *   - `in-menu`:  a Spell UI menu holds it, so it's a menu's ROW (epic `editor` P29), not a button:  see below
   *   - `in-dialog`:  a modal's actions hold it (epic `language` T155), so its click closes the modal once the action
   *     has run, as a dialog's own buttons do -- unless the action said `... without closing` (`closeDialogOf()`)
   *   - `answer`:  what `the result` is once its click has closed the modal, `ok` or `cancel` (`<action ok />`),
   *     or the button's own word (`<action discard />`, P64);
   *     the compiler gives a modal's button with neither its action's name, `save the thing`
   * - `<action ok />` with no action of that name (`answer`, nothing up the chain):  a button that just closes the modal,
   *   labelled in the program's language, OK or Cancel (`dialog-ok`, `dialog-cancel`), its `title` instead if it has one.
   *   - A button's own answer the same (`<action discard title="Discard your changes" />`, epic `language` P64):
   *     labelled by its `title`, else its word, `Discard`.
   * - An action nobody up the chain has:  a disabled button (or row) of its name, and a warning;
   *   the compiler said so already.
   * - Knows nothing of Spell UI but its tags:  the page draws them.
   *
   * A menu's ROW, `<menu><action "save"/></menu>` (`in-menu`):
   * - A `<ui-action>`, handed the action itself (its `action`), which it reads LIVE:  its title, icon and key,
   *   greyed while not enabled, ticked while selected;  a click runs it (`run("click")`), through the core.
   * - Its key in Spell UI's words, `mod+S` for spell's `meta+S`:  ⌘ on a Mac, Ctrl elsewhere (`menuKeysOf()`).
   * - `icon-only` goes on to it, Spell UI's own:  its icon alone at every width, its title its tooltip and name,
   *   still folded into a `shrinkable` toolbar's `…` menu with the rest.
   */
  drawAction(thing: unknown, name: string, props: Record<string, unknown> = {}, ...children: unknown[]): Drawing {
    const { [ICON_ONLY]: iconOnly, [IN_MENU]: inMenu, [IN_DIALOG]: inDialog, [ANSWER]: answer, title, ...given } = props
    const found = core.actionOf(thing as object | undefined, name)
    // a `title` the tag gives is what it shows, over the action's own:  `<action "restart the game" title="Restart"/>`
    const action =
      found && typeof title === "string" ? (Object.create(found, { title: { value: title } }) as typeof found) : found
    // `<action ok />`, `<action discard />` with no action of that name:  it just closes the modal (epic `language` T155, P64)
    if (!action && typeof answer === "string" && answer && !inMenu) {
      const closes = (event: Event) => closeDialogOf(event, answer)
      const text = children.length ? children : [title ?? answerLabelOf(answer)]
      return h(BUTTON_TAG, { onClick: closes, ...given }, ...text) as unknown as Drawing
    }
    if (!action) {
      console.warn(`<action>:  nothing here has an action \`${name}\``)
      const tag = inMenu ? MENU_ROW_TAG : BUTTON_TAG
      return h(
        tag,
        { disabled: true, ...given },
        ...(children.length ? children : [title ?? name])
      ) as unknown as Drawing
    }
    if (inMenu) {
      const row: Record<string, unknown> = { "prop:action": action }
      if (action.shortcut) row.shortcut = menuKeysOf(action.shortcut)
      if (iconOnly) row[ICON_ONLY] = true
      return h(MENU_ROW_TAG, { ...row, ...given }, ...children) as unknown as Drawing
    }
    const tip = () =>
      action.shortcut ? `${action.title} (${keysOf(action.shortcut, !!core.input?.isMac)})` : undefined
    const own: Record<string, unknown> = {
      icon: action.icon,
      title: tip,
      disabled: () => !action.isEnabled,
      onClick: () => action.run("click")
    }
    if (iconOnly) own["aria-label"] = () => action.title
    // a modal's button:  the modal closes once its click has run the action, as for its own OK
    if (inDialog) {
      const run = () => action.run("click")
      own.onClick = (event: Event) =>
        closeDialogOf(event, answer ?? name, { thing: action.thing, name: action.name, run })
    }
    const text = iconOnly || children.length ? children : [() => action.title]
    return h(BUTTON_TAG, { ...own, ...given }, ...text) as unknown as Drawing
  },

  /**
   * The right-click menu of the element around it, written in a drawing (`<context-menu>`, epic `language`):
   * a hidden `<spell-context-menu>`, which draws nothing.
   * - `items`:  its items, each an action's method (`autoPlay`), `-` a line between groups;
   *   or an action and the attributes its tag gave, `["undo", { "icon-only": true }]`, which go to its row.
   * - The page's right click on the element around it finds it, and shows its items (the app's `ActionMenus`):
   *   its `menuItems()` gives them, each found from `thing` up its chain as the menu shows (`core.menuItemsOf()`),
   *   so they read their titles and enabled live, and run through the core.
   * - An item `{ menu: "game menu" }`:  every item of the menu of that name, the program's drawn `<menu "game menu">` or a
   *   template's, as it shows when the menu shows (`<context-menu "game menu">`, epic `language` T156).
   */
  drawContextMenu(thing: unknown, items: readonly ContextMenuItem[]): Drawing {
    const remember = (element: HTMLElement & ContextMenuElement) => {
      element.menuItems = () => core.menuItemsOf(thing as object | undefined, items)
    }
    return h(CONTEXT_MENU_TAG, { hidden: true, ref: remember }) as unknown as Drawing
  },

  /**
   * Draw the views of each of `types` again after an edit, keeping every element the page has (epic `editor`,
   * Edit Without Redraw):  each view that draws again finds the element each thing it holds already has.
   * - So a board drawn again keeps its 52 cards:  the same elements, with what they hold, moved to the new drawing.
   *   - Its piles too, drawn by their ids (`<column "C1" />`):  `h()` finds each one's element.
   * - `everything`:  every view.
   * - `parts`:  each part of a drawing whose code changed (`drawPart()`),
   *   drawn again ALONE, from the new program's drawing (epic `notebook` P4).
   *   - One it can't find draws its type again, whole.
   *   - A part whose code changed only in where it's written (`drawsAgain: false`) is found again by its new code,
   *     and nothing draws.
   *   - One the edit marks `kept` (a part moved, epic `notebook` I6) is handed back to the drawing around it,
   *     which draws again:  its elements go where that drawing says, nothing else about them changes.
   * - Done by the time it returns.
   * - A drawing changing for any other reason makes its elements as usual:  this is only for an edit.
   */
  drawAgain(types: readonly string[] | "everything", parts: readonly PartEdit[] = []): void {
    keptElements = new Map()
    keptElementsById = new Map()
    noteElementsIn(core.appElement())
    try {
      if (types === "everything") everyDrawing.changed()
      else {
        const wholeTypes = new Set(types)
        const drawings = new Map<object, Map<string, Array<() => Drawing>>>()
        keptParts = partsToKeep(parts.filter((edit) => edit.kept))
        for (const edit of parts) {
          if (edit.kept || (edit.drawsAgain && wholeTypes.has(edit.type))) continue
          if (!takePartEdit(edit, drawings) && edit.drawsAgain) wholeTypes.add(edit.type)
        }
        for (const type of wholeTypes) drawingOfType(type).changed()
      }
      core.flush()
    } finally {
      keptElements = undefined
      keptElementsById = undefined
      letGoOfUntakenParts()
    }
  },

  /**
   * `drawable`'s OWN drawing, in its own error boundary, never its element -- `null` if it can't draw (no `draw()`).
   * - What `drawThing()` draws for a thing with no element, and what a view's element draws inside.
   * - Its `draw()` re-runs when something it read OUTSIDE its live values changes,
   *   e.g. the `is face down` an `if` chose by:  the card's node is drawn again, nothing else.
   *   Its live values update on their own.
   * - The error boundary is `drawInBoundary()`'s.
   *   A thing whose `draw()` is `@drawn` brings its own:  it's called straight.
   * - Its dates as its view's line says, `dates are shown as ...` under its heading (`static datesShown`, epic
   *   `spell-main` P15), else as the line around it says:  `around`'s, the nearest view's line outside its element
   *   (`SpellElement`), else the drawing's around it (`datesHere()`).
   *   - Everything it draws follows it, views inside it too, however deep:  each one's element asks for it again,
   *     as a context stops at an element's edge.
   *   - Its thing remembers it, for its handlers' `&` (`noteDatesDrawn()`).
   */
  drawOwn(drawable?: unknown, around?: () => string | undefined): Drawing | null {
    if (typeof (drawable as Partial<CanDraw> | undefined)?.draw !== "function") return null
    const thing = drawable as CanDraw
    // a second boundary around `@drawn`'s own would catch nothing more
    const draw = () => (isDrawn(thing.draw) ? thing.draw() : drawInBoundary(thing, () => thing.draw()))
    const own = (thing.constructor as { datesShown?: string }).datesShown ?? around?.()
    const dates = own ?? drawingMethods.datesHere()
    if (dates) core.noteDatesDrawn(thing, dates)
    if (!own) return draw()
    return createComponent(
      DATES_SHOWN as never,
      {
        value: own,
        get children() {
          return draw()
        }
      } as never
    ) as unknown as Drawing
  },

  /**
   * How the nearest view's line around this drawing shows dates, `dates are shown as ...` under its heading
   * (`drawOwn()`) -- `undefined` if there's none, or no drawing is around (a click handler, after an `await`).
   * - `core.dateShown()` reads it first.
   */
  datesHere(): string | undefined {
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- Solid's `useContext()` is no React hook:  any owner reads it
    return (getOwner() ? useContext(DATES_SHOWN) : null) ?? undefined
  },

  /**
   * What a loop in a live value answered, as Solid can draw it:  a spell `List`'s items, or anything else as it is.
   * - e.g. `h("div", () => core.listDrawn(core.map(this.books, ...)))`:  Solid draws an array, never a `List`,
   *   so the loop's items would silently show nothing (epic `language`, r2).
   * - Reads its items, in the live value:  so it follows them.
   */
  listDrawn(value: unknown): Drawing {
    return (value instanceof List ? value.items : value) as Drawing
  },

  /**
   * A list written in braces in a drawing, as Solid can draw it:  `{its author name}`, `{the cards}` (epic `data` I57).
   * - Solid can't draw a spell `List`:  handed one, the element fails to draw.
   * - Things that draw draw:  `drawItems()`, each kept by identity.
   * - Anything else in it shows as words, with commas:  "Ann Author, Bob Writer", as a `List` prints.
   * - Reads its items, in the live value:  so it follows them.
   * - Not a list after all (nothing yet, say):  as it is.
   */
  listShown(value: unknown): Drawing {
    const items = value instanceof List ? value.items : value
    if (!Array.isArray(items)) return value as Drawing
    const drawsItself = items.length > 0 && items.every((item) => typeof item?.draw === "function")
    if (drawsItself) return value instanceof List ? core.drawItems(value) : items.map((item) => core.drawThing(item))
    return items.join(", ")
  },

  /**
   * Any value, as a drawing shows it in braces, whatever it turns out to be as the page runs (epic `data-explorer` I15):
   * what `{the row's (prop) property}` and a cell's `value={...}` show, whose kind only the run knows.
   * - A date in words, as the program shows dates (`dateShown()`).
   * - A thing that draws itself, drawn (`drawThing()`).
   * - A record, a thing with no drawing of its own:  its name, else the id it's kept under in its place, else its id.
   * - A list:  each item so, with commas;  one of things that draw themselves, as `listShown()` draws it.
   * - Any other object:  its JSON.  Text, a number, nothing, a drawing:  as it is.
   * - So Solid is never handed what it can't draw:  a `Date` or a record broke the whole row around it.
   */
  valueShown(value: unknown): Drawing {
    if (value instanceof Date) return core.dateShown(value)
    if (value instanceof List || Array.isArray(value)) {
      const items: unknown[] = value instanceof List ? value.items : value
      if (items.length && items.every(drawsItself)) return core.listShown(value)
      return items.map((item) => textShown(core.valueShown(item))).join(", ")
    }
    if (!value || typeof value !== "object" || isNode(value)) return value as Drawing
    if (drawsItself(value)) return core.drawThing(value)
    if (value instanceof Thing) {
      const name = (value as { name?: unknown }).name
      if (typeof name === "string" || typeof name === "number") return `${name}`
      return core.savedIdOf(value) ?? value.id
    }
    return JSON.stringify(value)
  },

  /**
   * `owner`'s property `name`, as a drawing shows it (`valueShown()`):  what `{the row's (prop) property}`, a cell's
   * `value={...}` reading it, and `{its job}` of a thing's type compile to (epic `data-explorer` I15, I17).
   * - `name`:  its key, its words, or a place's property, as `core.propertyNamed()` takes it.
   * - A link loaded by an id (`its "job" is a job, loaded by job id`, epic `data-explorer` P7):  the id it holds, drawn
   *   as a link, `<ui-link>`, as a table's link column draws it;  NO job is read, so a table of 500 rows asks for none.
   *   - What reads INTO the job (`the title of its job`, a hover card's facts) still reads it:  only showing doesn't.
   *   - A list of ids:  each one's link, with commas.
   * - Any other link, read:  waits and fails as a read in a drawing does (`whileWaiting()`):  a failure is the nearest
   *   `<failed>`'s, else a "⚠" with why in its tooltip, not the drawing around it failing (a thing living under the
   *   row, `a film's studio lives at "..."`, its server answering 404).
   * - Any other:  its value, read as any read of it is (`propertyNamed()`;  a getter of a thing's too).
   */
  propertyShown(owner: unknown, name: unknown): Drawing {
    if (!owner || typeof owner !== "object") return undefined
    const words = typeof name === "string" ? name : (name as { name?: unknown } | undefined)?.name
    if (typeof words !== "string") return undefined
    const isThing = owner instanceof Thing
    const key = isThing ? declaredFieldNamed(owner.constructor, words) : undefined
    const info = key === undefined ? undefined : schemaOf(owner.constructor).info(key)
    if (info?.link && info.loadedBy) return linkedIdsShown(getProp(owner, info.loadedBy))
    // any other link (one it holds the address of, or one living under it, `a post's comments live at "..."`) is
    // read here, so it may wait, and fail:  drawn as any read that waits is, its failure the nearest `<failed>`'s,
    // else a "⚠", never the whole drawing around it
    if (info?.link) return core.whileWaiting(() => core.valueShown(core.propertyNamed(owner, words)))
    const value =
      isThing && key === undefined && words in owner
        ? (owner as unknown as Record<string, unknown>)[words]
        : core.propertyNamed(owner, words)
    return core.valueShown(value)
  },

  /**
   * Each item of `list`, drawn in its own error boundary -- `null` if `list` has no items to draw.
   * - Compiles from `draw each card in the deck` / `draw cards of the deck` -- see `rules/draw/DrawItems.ts`.
   *   And what a viewable list's element holds as its children -- see `drawThing()`.
   * - A list with its own `to draw each item` (`drawEachItem()`) draws each item with it, in a boundary of the list's:
   *   the wrapper each item is drawn in (epic `spanish` P20).
   *   - A viewable list's default draws the item itself, in the item's own boundary:  no second one around it.
   * - Any other list's item draws as itself (`drawThing()`).
   * - Kept by IDENTITY (`<For>`):  an item added, removed or moved changes only its own node.
   * - A long list draws what fits, and more as you scroll:  `drawnInWindow()`.
   */
  drawItems(list: unknown): Drawing | null {
    // NOT `list.items` here:  read in the caller's drawing, every change to the list would draw it all again
    if (!list || typeof list !== "object" || !("items" in list)) return null
    const { drawEachItem } = list as Partial<DrawsEachItem>
    const drawItem =
      typeof drawEachItem !== "function"
        ? (item: unknown) => core.drawThing(item)
        : drawEachItem === DEFAULT_DRAW_EACH_ITEM
          ? (item: unknown) => drawEachItem.call(list, item)
          : (item: unknown) => drawInBoundary(list, () => drawEachItem.call(list, item))
    return drawnInWindow({
      items: () => (list as { items: unknown[] }).items,
      drawItem,
      key: () => list as object,
      ...SPELL_WINDOW
    })
  },

  /**
   * A loop's drawing, one for each item of `list`:  what `for each ... draw` compiles to, in a drawing.
   * - Up to `MOST_AT_ONCE` items, or on a page that can't watch them come near the view:  `core.map()`, drawn together.
   * - A long list draws what fits, and more as you scroll, however the program wrote it:  `drawnInWindow()`.
   * - Reads the list here, as `core.map()` does:  what draws it follows it.
   * - A spell `List`'s drawings come back as an array:
   *   Solid can't draw a `List` (epic `data` P24, a Pokémon's kinds).
   */
  drawEach(list: unknown, each: (item: unknown, position: number, list: unknown) => Drawing): Drawing {
    const items = () => (Array.isArray(list) ? list : (list as { items?: unknown[] } | undefined)?.items)
    const all = items()
    if (!all || all.length <= MOST_AT_ONCE || !canDrawInWindows()) {
      return core.listDrawn(core.map(list as never, each as never))
    }
    return drawnInWindow({
      items: () => items() ?? [],
      key: () => list as object,
      // its position read only when `each` takes one (`rowAt()`)
      drawItem: (item, position) =>
        rowAt(position, each.length > 1, (at) => madeOnce(each(item, at, list)) as JSX.Element),
      ...SPELL_WINDOW
    })
  },

  ////////////////
  // ## Mounting
  ////////////////

  /**
   * Mount `view`'s drawing into `core.appElement()`, as the program's page:
   * what `App.start()` and `Page.start()` do (`start the game`, `start the counter notebook`).
   * - Creates a `core.REACT_APP_ROOT_ID` container `div` if there's none.
   * - On a page that defines elements, that's the view's element, `<solitaire-app>`, its drawing inside it.
   * - Starting again replaces what's drawn there.
   * - SIDE EFFECT: appends a `div` to `document.body` the first time it's called, if the host set no `appRoot`.
   * - With `core.appLayout` (a `<spell-viewer>` with markup inside it):  draws nothing, saying so on the console.
   * - With no page at all, e.g. a program run in node:  nothing, as an app starts by itself (`startedByItself()`).
   */
  startDrawing(view: CanDraw): void {
    if (typeof document === "undefined") return
    if (core.appLayout) {
      core.console.log(`${view.constructor.name}:  its page's markup draws it, not its \`to draw\``)
      return
    }
    let element = core.appElement()
    if (!element) {
      element = document.createElement("div")
      element.id = core.REACT_APP_ROOT_ID
      document.body.appendChild(element)
    }
    core.mountApp(view, element)
  },

  /**
   * Mount `app`'s drawing into `element` -- replacing what was there -- and return how to take it down again.
   * - What `App.start()` does, into `core.appElement()`.
   * - SIDE EFFECT:  `element.spellRoot` is the mounted app:
   *   so a runner can `unmount()` it before running a program again (`runCompiled()`).
   * - SIDE EFFECT:  `element` gives what's drawn inside it the program's widget defaults (`core.useDefaults()`).
   * - SIDE EFFECT:  ⌘Z and ⇧⌘Z undo and redo while it has the focus, until it's unmounted (`listenForUndoKeys()`).
   * - SIDE EFFECT:  a `<ui-table editable>` of its things writes them (`listenForTableEdits()`).
   * - SIDE EFFECT:  a `<ui-table sort="the order">`'s header click sets the page's sort (`listenForTableSorts()`).
   * - SIDE EFFECT:  a `<ui-table search="its searches">`'s boxes set the page's search (`listenForTableSearches()`).
   * - SIDE EFFECT:  notes the person's clicks and key presses in it, which let it drive the editor just after
   *   (`listenForGestures()`, epic `language` P71).
   * - SIDE EFFECT:  the run's host shows its icon as the tab's, and again as it changes, until it's unmounted
   *   (`showTabIcon()`, epic `editor` P50).
   */
  mountApp(app: CanDraw, element: HTMLElement): MountedApp {
    ;(element as AppElement).spellRoot?.unmount()
    // its widget defaults first, so its widgets draw with them (epic `language` P29)
    core.handDefaultsTo(element)
    // a root of its own:  `start the game` may run inside the host's drawing (a runner's effect),
    // whose owner would otherwise own the app's drawing -- and hold or re-run it with the host's
    const dispose = runWithOwner(null, () => render(() => core.drawThing(app), element))
    const stopUndoKeys = listenForUndoKeys(element)
    const stopTableEdits = listenForTableEdits(element)
    const stopTableSorts = listenForTableSorts(element)
    const stopTableSearches = listenForTableSearches(element)
    const stopGestures = listenForGestures(element)
    const stopTabIcon = showTabIcon(app, core.siteHost)
    const mounted: MountedApp = {
      app,
      unmount() {
        dispose()
        stopUndoKeys()
        stopTableEdits()
        stopTableSorts()
        stopTableSearches()
        stopGestures()
        stopTabIcon()
        if ((element as AppElement).spellRoot === mounted) delete (element as AppElement).spellRoot
      }
    }
    ;(element as AppElement).spellRoot = mounted
    return mounted
  }
})
Object.assign(core, drawingMethods)

/**
 * Have `host` show `app`'s icon as the tab's (`App.icon`, `iconColor`):  now, and again as either changes;
 * returns what puts the host's own back.
 * - Only an app that says one, on a host that shows them (`SiteHost.showIcon()`):  else nothing, and nothing to undo.
 * - A value with a `/` or a picture's ending is a file of the project, found as `draw its thumbnail` finds one
 *   (`core.addressOfFile()`);  any other is an icon's name.
 * - A root of its own, as the app's drawing is:  the runner's effect that mounts it never owns it.
 */
function showTabIcon(app: CanDraw, host: SiteHost | undefined): () => void {
  const show = host?.showIcon?.bind(host)
  if (!show || !("icon" in app)) return () => {}
  const said = app as unknown as { icon?: unknown; iconColor?: unknown }
  let shown = false
  const dispose = runWithOwner(null, () =>
    createRoot((dispose) => {
      createEffect(
        // the program's getters:  a write one makes to what it read never runs them again
        guardedDrawing(() => [said.icon, said.iconColor] as const),
        ([icon, color]) => {
          const tabIcon = tabIconFor(icon, color)
          if (!tabIcon && !shown) return
          shown = !!tabIcon
          show(tabIcon)
        }
      )
      return dispose
    })
  )
  return () => {
    dispose()
    if (shown) show(undefined)
  }
}

/** What `showTabIcon()` hands the host for an app's `icon` and `iconColor`;  `undefined` for no icon. */
function tabIconFor(icon: unknown, color: unknown): TabIcon | undefined {
  if (typeof icon !== "string" || !icon.trim()) return undefined
  if (PICTURE_FILE.test(icon)) return { address: core.addressOfFile(icon) }
  return { name: icon.trim(), ...(typeof color === "string" && color.trim() && { color: color.trim() }) }
}

/** An icon that's a picture, a file:  a `/` in it, or a picture's ending (`icon.png`, `logo.svg`). */
const PICTURE_FILE = /\/|\.(png|svg|ico|jpe?g|gif|webp|avif)$/i

////////////////
// ## `@drawn`
////////////////

/**
 * `@drawn draw() { ... }`:  the drawing in its own error boundary, the same boundary `core.drawThing()` gives.
 * - So its drawing neither re-runs when the card's reads change, nor dies with the card's errors:
 *   the card's drawing re-runs by itself, inside its boundary.
 * - What compiled TypeScript (`ts/solid`) and hand-written classes write.
 *   - Both targets draw a thing with `core.drawThing(card)`:
 *     javascript's `draw()`, with no decorators, gets the same boundary there.
 *   - ONE boundary, `drawInBoundary()`, for both targets.
 * - SIDE EFFECT:  marks the method it returns (`isDrawn()`), so `drawThing()` calls it straight:
 *   no second boundary around it.
 * - A standard (TC39) method decorator, `@spell/core`'s like `@prop`.
 *   NOTE: lowered by esbuild (`vite.decorators.ts`), so it MUST start its line.
 */
export function drawn<This extends object, Draw extends (this: This) => Drawing>(
  draw: Draw,
  _context: ClassMethodDecoratorContext<This, Draw>
): Draw {
  const drawInItsBoundary = function (this: This): Drawing {
    return drawInBoundary(this, () => draw.call(this))
  }
  Object.defineProperty(drawInItsBoundary, DRAWN, { value: true })
  return drawInItsBoundary as Draw
}

/** The dates line of the nearest view around a drawing, `"short numeric date and time"` -- see `drawOwn()`. */
const DATES_SHOWN = createContext<string | null>(null)

/**
 * `draw()`'s drawing, for `thing`, in its own error boundary:
 * `drawThing()`'s and `@drawn`'s, the ONE boundary both targets draw in.
 * - Through `createComponent()`, as Solid's JSX does:  untracked, so what `draw()` reads is its own, not the caller's.
 * - `draw()` runs in a memo, inside the boundary:
 *   again only for what IT read, never because the boundary re-reads its children
 *   (rc.13's did, whenever anything under it changed:  a list grew, a card flipped).
 * - When `draw()` (or a live value in it) throws:
 *   - one line on the program's console
 *   - a cancelable `ui-error` from the app's element (`{ error, thing }`)
 *   - a small stand-in, unless that event was cancelled:  made once, even as the drawing around it changes
 *     (`<Errored>` builds its fallback once;  `drawing.test.ts` pins it)
 *   - The rest of the drawing keeps working;  the boundary heals when the thing draws again.
 * - A thing whose class `drawsWaiting` holds its whole drawing until a value it reads answers:
 *   an `if`, or an attribute of the drawing's outermost element, has no spot of its own for one, and with no
 *   `<Loading>` at all the program stays blank.
 *   - Meanwhile a spinner (`waitingLoader()`);  a page's (or an app's), a bigger one in the middle of its room
 *     (`pageWaitingLoader()`), its layout's menus drawn round it (a "…" before,
 *     which read as a blank page).
 *   Inside the boundary:  a `<Loading>` outside a view's element doesn't cover what's inside it (epic `language` P8).
 * - A thing whose class `revealsInOrder` (a page) shows what waits in its drawing top-down (Solid's `<Reveal>`,
 *   epic `solid-2-final` P33):  a section whose read answers first still waits for the ones above it.
 *   - What waits is each read in its drawing, `core.drawRead()` and `core.whileWaiting()`:  their `<Loading>` is
 *     outside their `<Errored>`, as an error boundary between hides it from the `<Reveal>`.
 *   - So is a thing it draws, in a boundary of its own:  what waits in there shows on its own.
 */
function drawInBoundary(thing: object, draw: () => Drawing): Drawing {
  return createComponent(Errored, {
    fallback: (error: () => unknown) => drawingFailed(thing, error()),
    get children() {
      const boundary = getOwner()
      const drawing = () =>
        createMemo(
          // a write it makes to what it read never draws it again
          guardedDrawing(() => {
            // an edit to its type draws it again (`drawAgain()`)
            everyDrawing.track()
            drawingOfType(thing.constructor.name).track()
            const made = () => withPartsOwner(boundary, () => madeOnce(draw()))
            if (!revealsInOrder(thing)) return made()
            // its sections show top-down, each once those above it have:  never the bottom one first
            return createComponent(Reveal, {
              get children() {
                return made()
              }
            }) as unknown as Drawing
          })
        ) as unknown as Drawing
      if (!drawsWaiting(thing)) return drawing()
      if (!drawsInItsChildren(thing)) return standInFor(drawing, waitingLoader)
      warnOfWholeAppHeld(thing)
      return standInFor(drawing, pageWaitingLoader)
    }
  })
}

////////////////
// ## Drawing again after an edit (`core.drawAgain()`)
////////////////

/** Read by every drawing:  an edit that changes them all changes it. */
const everyDrawing = new Tracker()

/** Read by each type's drawings, by the type's name:  it outlives the type's class, which an edit replaces. */
const DRAWINGS_OF_TYPES = new Map<string, Tracker>()

/** The tracker the drawings of type `name` read. */
function drawingOfType(name: string): Tracker {
  let cell = DRAWINGS_OF_TYPES.get(name)
  if (!cell) DRAWINGS_OF_TYPES.set(name, (cell = new Tracker()))
  return cell
}

/**
 * Follow the edits to `thing`'s type, as a view's own drawing does:  a drawing that calls this, in a memo, is drawn
 * again by an edit to that type (`core.drawAgain()`).
 * - For a drawing made outside `drawThing()`:  a site's layout panes, each drawn by the layout's method itself
 *   (`SiteBase.drawSlot()`;  epic `editor` P35).
 */
export function followsEditsOf(thing: object): void {
  everyDrawing.track()
  drawingOfType(thing.constructor.name).track()
}

/** One part of a drawing, `drawPart()`'s. */
type DrawnPart = {
  /** the thing whose drawing holds it */
  thing: object
  /** its thing's type's name;  none for a drawing outside a type */
  type: string | undefined
  /** what it draws with now */
  make: () => Drawing
  /** changed to draw it again */
  again: Tracker
  /** what it drew:  a live value, handed to the drawing around it */
  drawing: Drawing
  /** ends its drawing;  `undefined` when its drawing is ended with the drawing around it, so it can't be kept */
  letGo?: () => void
  /** which drawing around it has it now:  see `letGoOfPartWithThisDrawing()` */
  drawnBy?: symbol
  /** the boundary holding it;  `null` if none */
  owner: ReturnType<typeof getOwner>
}

/** The parts drawn now, by their thing's type's name. */
const PARTS_OF_TYPES = new Map<string, Set<DrawnPart>>()

/** The parts drawn now of type `name`. */
function partsOfType(name: string): Set<DrawnPart> {
  let parts = PARTS_OF_TYPES.get(name)
  if (!parts) PARTS_OF_TYPES.set(name, (parts = new Set()))
  return parts
}

/** How a part inside a part's code calls `drawPart()`. */
const DRAW_PART_CALL = "core.drawPart("

/** While `partsDrawnBy()` runs a drawing:  each part's `make`, in order, collected and not drawn. */
let collectingParts: Array<() => Drawing> | undefined

/** While a drawing runs in its boundary:  that boundary, which holds its parts. */
let partsOwner: ReturnType<typeof getOwner> = null

/** Run `drawing` with `boundary` holding the parts it draws, then put back the one around it. */
function withPartsOwner<T>(boundary: ReturnType<typeof getOwner>, drawing: () => T): T {
  const around = partsOwner
  partsOwner = boundary
  try {
    return drawing()
  } finally {
    partsOwner = around
  }
}

/** While an edit draws a type again:  the parts it keeps. */
let keptParts: KeptParts | undefined

/** The parts an edit keeps, for the drawing it draws again to take. */
type KeptParts = {
  /** by their thing, then by their code in the new drawing */
  wanted: Map<object, Map<string, DrawnPart[]>>
  /** the ones not taken yet */
  waiting: Set<DrawnPart>
}

/** What `edits` keep:  each part drawn now with an edit's old code, for a drawing with its new code. */
function partsToKeep(edits: readonly PartEdit[]): KeptParts | undefined {
  if (!edits.length) return undefined
  const kept: KeptParts = { wanted: new Map(), waiting: new Set() }
  const drawnNow = new Map<string, DrawnPart[]>()
  for (const edit of edits) {
    const key = `${edit.type}\n${edit.was}`
    if (!drawnNow.has(key)) {
      const ofType = [...(PARTS_OF_TYPES.get(edit.type) ?? [])]
      drawnNow.set(
        key,
        ofType.filter((part) => part.letGo && part.make.toString() === edit.was)
      )
    }
    const part = drawnNow.get(key)!.shift()
    if (!part) continue
    let ofThing = kept.wanted.get(part.thing)
    if (!ofThing) kept.wanted.set(part.thing, (ofThing = new Map()))
    ofThing.set(edit.now, [...(ofThing.get(edit.now) ?? []), part])
    kept.waiting.add(part)
  }
  return kept
}

/** The part kept for a drawing of `thing` with code `make`, first drawn first:  it's taken, so the edit won't end it. */
function takeKeptPart(thing: object, make: () => Drawing): DrawnPart | undefined {
  const part = keptParts?.wanted.get(thing)?.get(make.toString())?.shift()
  if (part) keptParts!.waiting.delete(part)
  return part
}

/**
 * When the drawing around it now ends, `part` ends too, unless a drawing since has taken it.
 * - The drawing a kept part leaves ends only after the new one has run, so its cleanup can come after the taking.
 */
function letGoOfPartWithThisDrawing(part: DrawnPart): void {
  const drawnBy = (part.drawnBy = Symbol())
  onCleanup(() => {
    if (part.drawnBy === drawnBy) letGoOfPart(part)
  })
}

/** The drawing around `part` ended:  it ends too, unless an edit is keeping it for the new one. */
function letGoOfPart(part: DrawnPart): void {
  if (keptParts?.waiting.has(part)) return
  if (part.type) partsOfType(part.type).delete(part)
  part.letGo?.()
}

/** The edit's drawing is done:  whatever it kept and didn't take ends, as it would have. */
function letGoOfUntakenParts(): void {
  const left = keptParts?.waiting
  keptParts = undefined
  left?.forEach(letGoOfPart)
}

/**
 * Take `edit` to the parts drawn now:
 * each one drawn with its old code finds its new code in its thing's drawing, as the new program has it,
 * and draws again with it (or only keeps it:  `drawsAgain: false`).
 * - `drawings`:  each thing's drawings run so far, by member, so a drawing runs once for every part of it.
 * - `false` when no part was drawn with the old code, or the new drawing has none with the new.
 */
function takePartEdit(edit: PartEdit, drawings: Map<object, Map<string, Array<() => Drawing>>>): boolean {
  const parts = [...(PARTS_OF_TYPES.get(edit.type) ?? [])].filter((part) => part.make.toString() === edit.was)
  if (!parts.length) return false
  for (const part of parts) {
    let ofThing = drawings.get(part.thing)
    if (!ofThing) drawings.set(part.thing, (ofThing = new Map()))
    let made = ofThing.get(edit.member)
    if (!made) ofThing.set(edit.member, (made = partsDrawnBy(part.thing, edit.member)))
    const next = made.find((make) => make.toString() === edit.now)
    if (!next) return false
    part.make = next
    if (edit.drawsAgain) part.again.changed()
  }
  return true
}

/**
 * The parts `thing`'s drawing `member` draws, each part's `make`, from the code it has now.
 * - Nothing is drawn:  `drawPart()` only collects each `make`, while this runs.
 * - Runs the drawing in a root of its own, thrown away after:  anything else it makes is let go.
 * - `[]` when it can't run.
 */
function partsDrawnBy(thing: object, member: string): Array<() => Drawing> {
  const draw = (thing as Record<string, unknown>)[member]
  if (typeof draw !== "function") return []
  const collected: Array<() => Drawing> = []
  collectingParts = collected
  try {
    createRoot((dispose) => {
      try {
        untrackReads(() => draw.call(thing))
      } finally {
        dispose()
      }
    })
  } catch {
    // a drawing that throws now:  its type draws again whole, and shows the error in its own place
    return []
  } finally {
    collectingParts = undefined
  }
  return collected
}

/** While an edit draws again:  each element on the page drawing a thing, not yet taken by the new drawing. */
let keptElements: Map<object, HTMLElement[]> | undefined

/**
 * While an edit draws again:  each view element named by its id (`<solitaire-stock-pile id="stock">`), by tag and id,
 * not yet taken by the new drawing -- see `h()`.
 */
let keptElementsById: Map<string, HTMLElement> | undefined

/** Note what's in `root`, through shadow roots:  a card's element is in its pile's light DOM, a pile's in the app's. */
function noteElementsIn(root: Element | ShadowRoot | null | undefined): void {
  if (!root) return
  for (const element of root.children as HTMLCollectionOf<HTMLElement>) {
    const { thing, component } = element as HTMLElement & { thing?: unknown; component?: { currentThing?: unknown } }
    if (thing && typeof thing === "object") {
      const elements = keptElements!.get(thing)
      if (elements) elements.push(element)
      else keptElements!.set(thing, [element])
    } else if (element.id && typeof component?.currentThing === "object" && component.currentThing) {
      // a view's tag the drawing named by its id:  it found its thing itself (the app's `SpellElement`)
      keptElementsById!.set(`${element.localName}#${element.id}`, element)
    }
    noteElementsIn(element)
    noteElementsIn(element.shadowRoot)
  }
}

/** The view element with tag `tag` and id `id`, as the page has it now, if an edit is drawing again and none has taken it. */
function keptElementWithId(tag: string, id: string): HTMLElement | undefined {
  const key = `${tag}#${id}`
  const kept = keptElementsById?.get(key)
  if (kept) keptElementsById!.delete(key)
  return kept
}

/** `thing`'s element with tag `tag`, as the page has it now, if an edit is drawing again and none has taken it. */
function keptElementFor(thing: object, tag: string): HTMLElement | undefined {
  const elements = keptElements?.get(thing)
  if (!elements) return undefined
  const at = elements.findIndex((element) => element.localName === tag)
  return at < 0 ? undefined : elements.splice(at, 1)[0]
}

/**
 * Does `thing`'s element show its drawing as its children, rather than in its shadow root?
 * - An app's and a page's do:  their classes say `drawsInItsChildren` (`App`, `Page`).
 */
function drawsInItsChildren(thing: object): boolean {
  return (thing.constructor as { drawsInItsChildren?: boolean }).drawsInItsChildren === true
}

/** Does `thing`'s drawing show what waits in it top-down (`<Reveal>`)?  A page's does:  `Page.revealsInOrder`. */
function revealsInOrder(thing: object): boolean {
  return (thing.constructor as { revealsInOrder?: boolean }).revealsInOrder === true
}

/** Does `thing`'s class say its drawing reads what waits, somewhere with no spot of its own for a "…"? */
function drawsWaiting(thing: object): boolean {
  return (thing.constructor as { drawsWaiting?: boolean }).drawsWaiting === true
}

/**
 * SIDE EFFECT:  says on the program's console that `app`'s whole drawing (or a page's) stays hidden until it answers.
 */
function warnOfWholeAppHeld(app: object): void {
  const type = (app as { spellType?: string }).spellType ?? app.constructor?.name ?? "app"
  core.console.warn(
    `${type}:  its draw() reads a value that waits, so nothing shows until it answers:  read it in a small part instead`
  )
}

/** Is `draw` a method `@drawn` made, which draws in its own boundary? */
function isDrawn(draw: Function): boolean {
  return (draw as { [DRAWN]?: boolean })[DRAWN] === true
}

/** A mounted app, as `mountApp()` returns it and leaves on its element (`spellRoot`). */
export type MountedApp = {
  /** The app drawn, e.g. the game:  a recompile that keeps the program's things starts it again (`carryOver()`). */
  app: CanDraw
  /** Take the app's drawing down, emptying its element. */
  unmount(): void
}

/** The element an app is mounted into. */
export type AppElement = HTMLElement & { spellRoot?: MountedApp }

/** A list with its own way to draw each item:  a viewable list's `drawEachItem()`, spell's `to draw each item`. */
type DrawsEachItem = {
  /** `item` drawn as one of the list's -- see `ViewableList.drawEachItem()`. */
  drawEachItem(item: unknown): Drawing
}

/** A viewable list's own `drawEachItem()`:  `drawItems()` adds no boundary around it. */
/** What `<action>` draws:  Spell UI's button, which the page defines. */
const BUTTON_TAG = "ui-button"

/** What `<context-menu>` draws where it is:  an element that draws nothing, holding its menu (`drawContextMenu()`). */
const CONTEXT_MENU_TAG = "spell-context-menu"

/**
 * A context menu's element, as the page finds it:  its `menuItems()` gives its items, ready to draw.
 * - `ActionMenus.showContextMenu()`, the app's, reads it.
 */
export type ContextMenuElement = { menuItems?: () => MenuItem[] }

/**
 * What a button that just closes a modal says, by its `answer`:  OK or Cancel in the program's language
 * (`dialog-ok`, `dialog-cancel`);  a button's own word with its first letter capitalised, `Discard` (epic `language` P64).
 */
function answerLabelOf(answer: string): string {
  if (answer === OK) return core.message("dialog-ok")
  if (answer === CANCEL) return core.message("dialog-cancel")
  return initialCaps(answer)
}

/** `<action>`'s own attribute:  its button shows only its icon. */
const ICON_ONLY = "icon-only"

/** `<action>`'s own attribute, which the compiler sets on one a Spell UI menu holds:  it draws a menu's row. */
const IN_MENU = "in-menu"
/** The core's own mark on an action in a modal's actions, `in-dialog`:  see `drawAction()`. */
const IN_DIALOG = "in-dialog"
/** `<action>`'s answer, the core's own, as the compiler writes it:  `answer="ok"` (epic `language` T155). */
const ANSWER = "answer"
/** The answers a modal's button may say it gives, `<action ok />`. */
const OK = "ok"
const CANCEL = "cancel"

/** What a menu's row is:  Spell UI's action, which the page defines. */
const MENU_ROW_TAG = "ui-action"

/** Spell's `meta`:  Command on a Mac, Control elsewhere, which Spell UI calls `mod`. */
const SPELL_META = /^meta$/i

/** The key names a Mac shows as symbols, in a key tip. */
const MAC_KEYS: Record<string, string> = {
  meta: "⌘",
  mod: "⌘",
  command: "⌘",
  shift: "⇧",
  option: "⌥",
  alt: "⌥",
  control: "⌃"
}

/**
 * A spell shortcut in Spell UI's words, for a menu's row to show:  `meta+S` => `mod+S`.
 * - Spell's `meta` is Command on a Mac and Control elsewhere (epic `elemental-spell` Q31);
 *   Spell UI's `meta` is the Meta key itself, and its `mod` is spell's `meta`.
 */
function menuKeysOf(shortcut: string): string {
  return shortcut
    .split("+")
    .map((key) => (SPELL_META.test(key.trim()) ? "mod" : key))
    .join("+")
}

/**
 * A spell shortcut as a key tip shows it:  `meta+shift+Z` is `⇧⌘Z` on a Mac, `Ctrl+Shift+Z` elsewhere;  `A` is `A`.
 * - `meta` is command on a Mac, control elsewhere, as `core.runShortcut()` reads it.
 */
function keysOf(shortcut: string, isMac: boolean): string {
  const parts = shortcut.split("+").map((part) => part.trim())
  const key = parts.pop() ?? ""
  const shown = key.length === 1 ? key.toUpperCase() : key
  if (isMac) {
    const order = ["control", "option", "alt", "shift", "meta", "mod", "command"]
    const symbols = parts.map((part) => part.toLowerCase()).sort((a, b) => order.indexOf(a) - order.indexOf(b))
    return `${symbols.map((part) => MAC_KEYS[part] ?? part).join("")}${shown}`
  }
  const names = parts.map((part) => (/^(meta|mod|control)$/i.test(part) ? "Ctrl" : initialCaps(part.toLowerCase())))
  return [...names, shown].join("+")
}

const DEFAULT_DRAW_EACH_ITEM = ViewableList.prototype.drawEachItem

/** The DOM event a drawing that failed sends -- the same name as Spell UI's. */
const ERROR_EVENT = "ui-error"

/** Marks a method `@drawn` made -- see `isDrawn()`. */
const DRAWN = Symbol("drawn")

/**
 * `drawing` MADE, if it's `h()`'s thunk (a function that makes the element) -- else `drawing` as it is.
 * - Compiled JavaScript's `draw()` returns `h("div", ...)`, a thunk.  Made here, inside the boundary's memo:
 *   - ONCE, in the memo:  a thunk left for Solid to make draws again in a loop beside a saved read
 *     (a `<for>` over a saved type beside other lines), measured on Solid 2.0.4 (`drawnReads.test.ts`);
 *     rc.13's boundary also made it again each time it re-read its children (a card added to a pile)
 *   - inside the boundary:  a tag or child that throws while it's made shows the stand-in
 *   - elements INSIDE it need nothing:  `h()` makes them as it makes their parent
 * - A fragment, `<>...</>`, is a list of them (`[h("a"), h("b")]`):  each made once, the same way.
 * - So is a loop among other drawn lines:  `core.map()` answers a spell `List`, which Solid can't put on a page.
 * - Any other function is a live value, which Solid calls itself, again when it changes:  in a memo of its own, as
 *   Solid's compiler puts a fragment's live values.  Left bare, the boundary called it again each time it re-read
 *   its children:  one that MAKES a drawing (`core.drawRead()`, a `<for>` over a saved type beside other lines) made a
 *   new read, which waited, then answered, which the boundary re-read, which made a new read ...  the page hung.
 *   - The memo runs it again only for what IT read.
 *   - `h()` marks its thunks with a symbol it keeps to itself, so it's read off a thunk of our own, `H_THUNK`.
 */
function madeOnce(drawing: Drawing): Drawing {
  if (Array.isArray(drawing)) return drawing.map(madeOnce)
  if ((drawing as unknown) instanceof List) return (drawing as unknown as List<Drawing>).items.map(madeOnce)
  if (isElementThunk(drawing)) return madeOnce(drawing() as Drawing)
  return isLiveValue(drawing) ? (createMemo(guardedDrawing(drawing)) as unknown as Drawing) : drawing
}

/** Is `value` a live value, a function Solid calls with nothing for what to draw now -- see `madeOnce()`? */
function isLiveValue(value: unknown): value is () => Drawing {
  return typeof value === "function" && value.length === 0
}

/**
 * What a drawing that failed shows:  a stand-in naming the thing, after telling the program and the page.
 * - SIDE EFFECTS:  one line on the program's console;  a cancelable `ui-error` from the app's element.
 * - `null`, drawing nothing, when the page cancelled that event.
 * - `null`, and nothing said, for an `AbortError`:  a read of a link given up on (`follow()`), as nobody's waiting.
 */
function drawingFailed(thing: object, error: unknown): Drawing | null {
  // a read given up on as its drawing went away (scrolled off):  nothing failed, and nothing to show;
  // a drawing still waiting for it never sees this, as `follow()` asks again for whoever holds it
  if ((error as Error | undefined)?.name === "AbortError") return null
  const type = (thing as { spellType?: string }).spellType ?? thing.constructor?.name ?? "thing"
  core.console.error(`${type}:  draw() failed`, error)
  // the page a site shows:  its error page instead, in its place (epic `mockup` P2)
  const site = core.RUNTIME?.site as { pageFailed?(thing: object, error: unknown): boolean } | undefined
  if (site?.pageFailed?.(thing, error)) return null
  const event = new CustomEvent(ERROR_EVENT, {
    bubbles: true,
    composed: true,
    cancelable: true,
    detail: { error, thing }
  })
  const target = core.appElement()
  if (target && !target.dispatchEvent(event)) return null
  const message = error instanceof Error ? error.message : String(error)
  // made NOW, as `madeOnce()` makes a drawing:  the boundary shows the stand-in once, as it is
  const standIn = core.message("cant-draw", { type })
  return madeOnce(h("span.spell-draw-error", { title: message, role: "alert" }, standIn) as unknown as Drawing)
}

/** Is `value` a DOM node, a drawing already?  None outside a page. */
function isNode(value: object): boolean {
  return typeof Node !== "undefined" && value instanceof Node
}

/** Does `value` draw itself:  a thing with a drawing of its own (a view), or anything else with a `draw()`? */
function drawsItself(value: unknown): boolean {
  if (!value || typeof value !== "object") return false
  if (value instanceof Thing) return value.draw !== Thing.prototype.draw || !!core.elementFor(value)
  return typeof (value as Partial<CanDraw>).draw === "function"
}

/** A value `valueShown()` showed, as text in a list of them:  `""` for nothing, or a drawing. */
function textShown(shown: Drawing): string {
  return typeof shown === "string" || typeof shown === "number" ? `${shown}` : ""
}

/**
 * The id or ids a link loaded by an id holds, each drawn as a link, as a table's link column draws its id
 * (`<ui-link>`;  `propertyShown()`):  with commas between;  nothing for none.
 */
function linkedIdsShown(held: unknown): Drawing {
  const ids = (held instanceof List ? held.items : Array.isArray(held) ? held : [held]).filter(
    (id) => id !== undefined && id !== null && id !== ""
  )
  if (!ids.length) return undefined
  const links = ids.map((id) => h(LINK_TAG, {}, `${id as string | number}`) as unknown as Drawing)
  return links.length === 1 ? links[0] : links.flatMap((link, at) => (at ? [", ", link] : [link]))
}

/** Spell UI's link:  what a link loaded by an id shows its id as. */
const LINK_TAG = "ui-link"
