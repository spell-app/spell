import { createEffect, getOwner, runWithOwner, untrack, type Owner } from "solid-js"
import { insert, type JSX } from "@solidjs/web"

import {
  flatParentFor,
  guardedDrawing,
  readsAsImpliedDefault,
  viewAttributeFor,
  kebabCase,
  whileOnlyShowing
} from "spell/util"
import { E, UI } from "spell/ui/core"
import { RootLoader } from "spell/ui/components/ui-root"
// By file:  a click's rule is all this needs
import { Dragging } from "spell/util/Dragging"
import { ListSelection } from "spell/util/ListSelection"
// By file:  plain DOM, the uploader's own reading of a desktop drop;  its family's barrel defines `<ui-uploader>`
import { DroppedFiles, type Arrival } from "spell/ui/components/ui-uploader/DroppedFiles"
import type { ElementApi, Core, MenuItem } from "spell/parser/core"
import { spellElementVocabulary } from "./SpellElement.en"
import { Glides } from "./Glides"
import { ActionMenus } from "./ActionMenus"
import { LONG_PRESS_EVENT, LongPress } from "spell/util/LongPress"
import { UIViewElements } from "./UIViewElements"

// Above the class:  its `elementSetup` reads it while the class is defined
/**
 * How a view's states look.
 * - A clickable thing (`:state(clickable)`):  the cursor controls have (`--ui-control-cursor`), unless its drawing says otherwise
 * - A draggable thing:  the browser's grab cursor (`--spell-drag-cursor` changes it), unless its drawing says otherwise
 *   - while it's dragged, `Dragging` shows the closed hand over the whole page
 *   - a finger drags it, rather than scrolling the page
 * - A list that will take what's dragged over it glows, a soft purple halo outside and in, a little out from its edges:
 *   - drawn by its `::after`, over its items, so it never moves them
 *   - `--spell-drop-glow` (a `box-shadow`), `--spell-drop-glow-gap` (how far out) and `--spell-drop-glow-radius`
 *     change it;  `--spell-drop-glow-inset` places it exactly, e.g. around a list's content, inside its padding
 * - Carried in a drag that leaves it where it is, a reordered list's item (`:state(lifted)`), it dims:
 *   `--spell-lifted-opacity` changes it.
 * - A list being reordered shows a blue line where the dragged items would go, its part `drop-line`:
 *   `--spell-drop-line` (a color) and `--spell-drop-line-width` change it.
 * - A selected thing (`:state(selected)`) has a purple outline:
 *   `--spell-selected-outline` and `--spell-selected-outline-offset` change it.
 * - A view that lays out as its drawing (`:state(lays-out-as-drawing)`, `laysOutAsDrawing`) has no box of its own:
 *   its drawing sits in its parent's layout as if written there, as a `<ui-card>`'s or `<ui-segment>`'s does.
 *   - A stack's or a stretched column's mark on it (`--_ui-stacked`, `--_ui-grown`, `reset.css`) reaches its
 *     drawing's top boxes, rather than being reset there.
 *   - The page's own rule giving its tag a `display` wins:  a rule from outside beats a `:host` one.
 * - A view that keeps its own box (`:state(keeps-its-box)`) shares a row it's in, a horizontal `<ui-stack>`'s, with the
 *   rest of the row (`flex: 1 1 auto`;  epic `editor` P50, Q102):  so a share of the row it draws (`width="50%"`) is a
 *   share of something, not of a box only as wide as what's in it.
 *   - The rule is in the sheet of what draws the row:  a view's shadow root (`STATES_CSS`), or the runner's, for
 *     an app's drawing (`SpellAppRunner.css`).
 */
/**
 * A view that keeps its own box, in a row (a horizontal stack's, the English tag or the Spanish), shares the row
 * (epic `editor` P50, Q102):  in the sheet of the shadow root that draws the row, so `STATES_CSS` holds it;
 * `SpellAppRunner.css` says the same for an app's drawing.
 */
const KEEPS_ITS_BOX_IN_A_ROW =
  ":is(ui-stack, es-pila):state(horizontal) > :state(keeps-its-box) { flex: 1 1 auto; min-inline-size: 0; }"

const STATES_CSS = `
  :host(:state(lays-out-as-drawing)) { display: contents; }
  :host(:state(lays-out-as-drawing)) > * { --_ui-stacked: inherit; --_ui-grown: inherit; }
  ${KEEPS_ITS_BOX_IN_A_ROW}
  :host(:state(clickable)) { cursor: var(--ui-control-cursor, pointer); }
  :host(:state(clickable)), :host(:state(draggable)) { user-select: none; -webkit-user-select: none; }
  :host(:state(draggable)) { touch-action: none; }
  :host(:state(draggable)) { cursor: var(--spell-drag-cursor, grab); }
  :host(:state(accepting-drop)) { position: relative; }
  :host(:state(accepting-drop))::after {
    content: "";
    position: absolute;
    inset: var(--spell-drop-glow-inset, calc(-1 * var(--spell-drop-glow-gap, 0.6em)));
    border-radius: var(--spell-drop-glow-radius, 0.8em);
    box-shadow: var(
      --spell-drop-glow,
      0 0 1.4em 0.2em rgb(150 80 255 / 0.55),
      inset 0 0 1.2em 0.2em rgb(150 80 255 / 0.45)
    );
    pointer-events: none;
    z-index: 1;
  }
  :host(:state(lifted)) { opacity: var(--spell-lifted-opacity, 0.4); }
  :host(:state(placing)) { position: relative; }
  [part~="drop-line"] {
    position: absolute;
    inset-inline: 0;
    height: var(--spell-drop-line-width, 2px);
    margin-top: calc(var(--spell-drop-line-width, 2px) / -2);
    background: var(--spell-drop-line, #2185d0);
    border-radius: var(--spell-drop-line-width, 2px);
    pointer-events: none;
    z-index: 2;
  }
  [part~="drop-line"].row {
    inset-inline: auto;
    inset-block: 0;
    width: var(--spell-drop-line-width, 2px);
    height: auto;
    margin-top: 0;
    margin-left: calc(var(--spell-drop-line-width, 2px) / -2);
  }
  :host(:state(selected)) {
    outline: var(--spell-selected-outline, 2px solid rgb(150 80 255 / 0.6));
    outline-offset: var(--spell-selected-outline-offset, 2px);
  }
`

/****************
 * ### `SpellElement`
 * The component behind a view's own element, e.g. `<solitaire-card>` for `a card is a view`.
 *
 * - A Spell UI component like any `ui-*` one:  its own shadow root, with the page's theme and base styles, then:
 *   - its type's own `<css>`, its class's `static css`, after its super-types' (`cssOf()`)
 *   - the project's stylesheet, so `.card .title` reaches inside it (`core.projectSheet()`)
 * - It draws its `thing`, through the program's runtime:  `core.drawOwn()`, in the thing's error boundary.
 *   - Its dates as its type's line says (`dates are shown as ...` under its heading), else as the nearest view's
 *     around it does, through shadow roots (`E.RootSettings.datesFor()`;  epic `spell-main` P15):  see `drawing`.
 * - Its outside is its type's (epic `drawable-thing` P8), named as Spell UI names its own elements' API:
 *   - each property its type declares is an attribute and a property:  `<game-card rank="1">`, `card.rank = 12`
 *   - each property stays the same on the element and its thing, both ways (P13):
 *     - the page's change is written to the thing
 *     - the thing's change is written to the element's attribute, so the inspector shows it
 *     - see `keepThingAndElementAgreeing()`
 *   - a property left unset shows no attribute, as an HTML element's doesn't, though it reads as its default
 *     (epic `prefs-and-undo` P7):  see `shownValueOf()`
 *   - each method of its type is a method:  `card.turnOver()` calls its thing's `turn_over()`
 *   - a property holding a thing shows as the thing's reference, and follows it (P18):
 *     `<solitaire-card pile="Tableau#T1">`
 *     - setting it sets the property, or, for the list holding it, moves the card -- see `writeReference()`
 *   - English names only, for now
 * - Which thing it draws (P9, J43):
 *   - drawn by the program:  the thing it's handed, and its `id` is that thing's name --
 *     `<solitaire-card id="queen-of-spades">`, see `nameAfterHandedThing()`
 *   - written by hand with an `id`, on any page:  the program's thing the id names,
 *     as the part of a reference after its `#` -- see `boundThing`
 *     - `<solitaire-tableau id="T1">` is `Tableau#T1`
 *   - written by hand with no `id`:  in a `<spell-viewer>`'s layout, the program's one thing of its type;
 *     elsewhere it makes its own, a new thing of its type, once mounted
 * - ONE tag per view template, defined the first time a program defines its elements (`defineFor()`).
 *   What the tag draws with is looked up when it draws (`SPELL_ELEMENTS`), so a program run again takes it over.
 * - Compiled TypeScript writes each type's own class on it, saying only what's the type's (epic `drawable-thing` P10):
 *   `class CardElement extends SpellElement<Card>`, with its attributes, its methods and its sheet.
 *   - The page builds the tag on that class (`core.useElement()`), so both targets draw the same element.
 *   - It reaches compiled code as `@spell/elements`:  see `spellElements.ts`.
 * - Dragging is opt-in, by the program's own words (epic `outline-spell` P28):
 *   - `it is draggable`, or `a "card" is a draggable view`:
 *     a card its list will give up can be dragged, with a mouse or a finger;
 *     it, and its list's items after it, follow the pointer
 *   - `- it is droppable`:  a pile that will take the card glows as it comes over (`:state(accepting-drop)`)
 *   - The pile hears the drag by its own handlers (`handlerFor()`):
 *     `- when a card is dragged over it:`, `dragged out of it`, `dropped on it`.
 *     - `- while a card is dragged over it:` sets what goes back as the card leaves (`core.startWhile()`).
 *   - A pile with no `dropped on it`:  the program hears `<thing>-drop` instead,
 *     e.g. `on card drop with a card and a pile` -- see `dropOn()`.
 *   - The web's own drag events say so as it goes:  `dragstart`, `dragenter`, `drop` ... (`Dragging`).
 *   - It shows the browser's grab cursor while it can be dragged, and the page the closed hand while it is (`STATES_CSS`).
 * - Reordering (P30):  `- its items can be reordered` lets people drag a list's items to new places in it.
 *   - The dragged items stay put, dimmed, while a line shows where they'd go;  a wait there moves them.
 *   - `immediately`:  no line, no wait, the items move as the pointer does.
 *   - See "Reordering", below.
 * - Selecting (P29):  `- it is selectable` -- a click selects a task in its list, shift and command select more
 *   (`onClickToSelect()`);  a selected task drags with the others.
 * - Part of `spell-runtime.js`:  NEVER value-imports `spell/parser/core`.
 *   Each runtime copy hands itself over in `installSpellElements()`.
 * - SEE:  its page in App UI's guide, `/components/app/spell-element`.
 ****************/
export class SpellElement<Thing extends object = object> extends E.UIComponent<typeof spellElementVocabulary> {
  @E.proto static vocabulary = spellElementVocabulary
  @E.protoMerged static elementSetup: Partial<E.ElementSetup> = {
    delegatesFocus: false,
    styleSheets: { "spell-element": STATES_CSS }
  }

  /** Each property its type declares, as an attribute -- set per tag, see `defineFor()`. */
  @E.proto static typeProperties: TypeProperty[] = []
  declare typeProperties: TypeProperty[]

  /** The thing a tag written by hand made for itself, with no `thing` set -- see `onMount()`. */
  @E.state private accessor ownThing: object | undefined = undefined

  render(): JSX.Element {
    return (
      <>
        {this.menuBar}
        {this.drawing}
        {this.dropLine}
      </>
    )
  }

  /**
   * An app's MENU BAR, above its drawing:  the menu its template names, `its menu bar is "game menu"`,
   * as a toolbar of `<ui-action>`s (epic `elemental-spell` P10).
   * - None for a thing whose template names none.
   * - A program running elsewhere (Python, `core.remote`) draws its own too:  each action runs there.
   */
  private get menuBar(): JSX.Element {
    const thing = this.currentThing
    const { entry } = this
    const items = thing && entry ? entry.core.menuBarOf(thing) : undefined
    if (!items?.length) return null
    const name = (thing!.constructor as { menuBar?: string }).menuBar
    return (
      <ui-toolbar part="menu-bar" aria-label={name}>
        {ActionMenus.itemsFor(items)}
      </ui-toolbar>
    )
  }

  /**
   * What we draw, the first of these there is:
   * - the thing the program handed us
   * - the program's thing our `id` names, or in a layout its one thing of our type (`boundThing`)
   * - the one we made
   * - The handed thing always wins:  our `id` is never looked up while we have one,
   *   so the id we take from it (`nameAfterHandedThing()`) can't make us draw another.
   */
  get currentThing(): Thing | undefined {
    const thing = this.handedThing ?? (this.idName || this.isInLayout ? this.boundThing : this.ownThing)
    return thing as Thing | undefined
  }

  /** The thing the program handed us, e.g. `draw the card`:  our `thing` property. */
  private get handedThing(): object | undefined {
    const { thing } = this
    return thing && typeof thing === "object" ? thing : undefined
  }

  /**
   * Our tag's `id`, e.g. `T1` -- `undefined` if it has none.
   * - Watched:  a page changing it makes a tag written by hand draw the thing the new id names.
   */
  @E.watches({ attributes: true, attributeFilter: ["id"] })
  get idName(): string | undefined {
    return this.domElement.id || undefined
  }

  /** What our tag draws with:  its class, and the runtime of the program that defined it last. */
  private get entry(): SpellElementEntry | undefined {
    return entryOf(this.domElement.localName)
  }

  /** Are we in a `<spell-viewer>`'s layout, its markup around the program?  See `SpellViewer.hasLayout`. */
  get isInLayout(): boolean {
    return !!this.domElement.closest("spell-viewer")
  }

  /**
   * The program's thing our `id` names, e.g. the tableau named `T1` for `<solitaire-tableau id="T1">` (J43):
   * as the reference `Tableau#T1` finds it, on any page.
   * - A sub-type's thing too (P18):  `<solitaire-pile id="stock">` is the stock, a stock-pile.
   * - Digits are a place:  `<solitaire-tableau id="1">` is the first tableau.
   * - With no `id`, in a layout:  its one thing of our type exactly.
   * - The program asked is the one that defined our tag last.
   *   - None of that class's:  the class of that name the program's things are of (`core.thingForReference()`),
   *     when another copy of the program loaded its classes again after the one that runs.
   * - `undefined` if there's none (yet).
   * - Tracked:  found as soon as the program makes it.  See `core.thingFor()`.
   * - Found by its `id`, it's kept:  while our id and our tag's program stay the same, it isn't looked for again
   *   (`foundById`), so what draws it no longer follows every thing the program makes.
   *   Its drawing may make things itself (a foundation's placeholder, `a new card whose rank is ace`):
   *   followed, that drew it again, which made another, for ever.
   */
  get boundThing(): object | undefined {
    const { entry, idName } = this
    if (!idName && !this.isInLayout) return undefined
    if (!entry) return undefined
    const kept = this.foundById
    if (idName && kept?.idName === idName && kept.entry === entry) return kept.thing
    const found =
      entry.core.thingFor(entry.Class, idName) ??
      // our tag defined last by another copy of the program (its classes loaded again):
      // the thing of the class the program's things are of, by its name, as a reference finds it
      (idName ? entry.core.thingForReference(`${entry.Class.name}#${idName}`) : undefined)
    if (idName && found) this.foundById = { idName, entry, thing: found }
    return found
  }

  /** The thing our `id` found last, and the id and tag's program it was found by -- see `boundThing`. */
  private foundById: { idName: string; entry: SpellElementEntry; thing: object } | undefined
  /** The thing we draw, as `onThingDrawn()` heard it last:  read without tracking it (`watchOnScreen()`). */
  private drawnThing: Thing | undefined
  /** What forgets our element on the screen again (`watchOnScreen()`), while we're on the page. */
  private stopWatchingScreen: (() => void) | undefined
  /** The core we hold keeping up with the page, while we're on it (`noteInput()`). */
  private inputCore: Core | undefined

  /**
   * Our thing's drawing -- nothing before our tag's runtime is known.
   * - An app's element shows its drawing as its children, so it draws only a `<slot>` here:
   *   its class `drawsInItsChildren`, and `core.drawThing()` hands the drawing over as our children
   *   (epic `elemental-spell` Q62).
   * - In a layout, or with an `id`, and no thing of ours in the program:  a stand-in saying so, not a blank (Q9).
   * - Our type's dates line, if it has one, is set on our element first, for the views inside us to find
   *   (`E.RootSettings.setDates()`);  with none, we draw ours as the nearest around us says (`datesAround()`).
   */
  get drawing(): JSX.Element {
    const thing = this.currentThing
    const { entry } = this
    if (!entry) return null
    const dates = (entry.Class as { datesShown?: string }).datesShown
    if (dates) E.RootSettings.setDates(this.domElement, dates)
    if (thing && drawsInItsChildren(entry.Class)) return <slot />
    if (thing) return entry.core.drawOwn(thing, () => this.datesAround()) as JSX.Element
    const isMissing = this.isInLayout || this.idName
    return isMissing ? <span class="spell-draw-error">{this.missingText(entry)}</span> : null
  }

  /** How the nearest view around our element shows dates, its type's line -- `undefined` if none says. */
  private datesAround(): string | undefined {
    const parent = flatParentFor(this.domElement)
    return parent ? E.RootSettings.datesFor(parent) : undefined
  }

  /**
   * Make the thing a tag on its own draws, with each value the page gave the tag:
   * `<card-image rank=ace suit=hearts />` is `new CardImage({ rank: "ace", suit: "hearts" })`.
   * - So its creation hook (`when creating a card image`) sees them, as it does in `a new card image whose rank is ace`
   *   (epic `language` T139).
   * - A property holding a thing takes the thing its reference finds;  one that finds nothing is left out.
   * - The list holding it (a card's `pile`) is left out:  joining one is a move, made once it exists (`writeReference()`).
   * - STATIC:  an element's own members can't take a name a type's method might have
   *   (the TypeScript writer's `ELEMENT_MEMBERS`)
   */
  private static makeOwnThing(element: SpellElement, entry: SpellElementEntry): object {
    const values: Record<string, unknown> = {}
    for (const property of element.typeProperties) {
      if (property.reference === "owner" || !element.pageWrote(property)) continue
      const value = element.elementValueOf(property)
      if (property.reference === "thing") {
        const target =
          typeof value === "string" && value.trim() ? entry.core.thingForReference(value.trim()) : undefined
        if (target) values[property.name] = target
      } else values[property.name] = SpellElement.valueFor(property, value)
    }
    return new (entry.Class as new (values: Record<string, unknown>) => object)(values)
  }

  /**
   * What our stand-in says, when the program has no thing for us:
   * e.g. `⚠ no Tableau named "T9"`, or `⚠ no Tableau, or more than one:  give it an id`.
   */
  private missingText(entry: SpellElementEntry): string {
    const { idName } = this
    const { name } = entry.Class
    return idName ? `⚠ no ${name} named "${idName}"` : `⚠ no ${name}, or more than one:  give it an id`
  }

  /**
   * Once on the page:  find or make our thing, and keep it and the element agreeing.
   * - Written by hand, handed no thing and with no `id`, outside a layout:  make a thing of our type, once.
   * - Handed a thing:  our `id` is its name (`nameAfterHandedThing()`).
   * - Each of our type's properties stays the same on our thing and our element:  `keepThingAndElementAgreeing()`.
   * - A viewable list the page wrote puts its own items in, as its children:  in a layout, nothing else draws it.
   *   Each is what its `to draw each item` draws (`core.drawItems()`), by default the item's own element.
   */
  onMount() {
    this.adoptProjectStyles()
    createEffect(
      () => !this.handedThing && !this.idName && !this.isInLayout,
      (isOnItsOwn) => {
        const { entry } = this
        // named by an id, or in a layout, the program's thing is ours:  never one of our own
        if (isOnItsOwn && !this.ownThing && entry) this.ownThing = SpellElement.makeOwnThing(this, entry)
      }
    )
    this.nameAfterHandedThing()
    // a viewable list the PAGE wrote (its thing found in a layout, or made here):
    // nobody draws it, so it puts its own items in, as its children -- after any the page gave it.
    // The program's own draw puts them in itself.
    insert(
      this.domElement,
      () => {
        const list = this.handedThing ? undefined : this.currentThing
        const { entry } = this
        return list && entry && "items" in list ? (entry.core.drawItems(list) as JSX.Element) : null
      },
      null
    )
    this.owner = getOwner()
    this.joinOurTag()
    this.keepThingAndElementAgreeing()
    this.loadSpellUIFamilies()
    this.isListItem = this.findIfListItem()
    this.countDrawnElements()
    this.numberItems()
    this.onChildrenDrawn()
    const mounted = super.onMount()
    // a drawing's `ui-*` elements whose light content a page sheet styles (a table's rows):
    // that sheet reaches in, once the runtime is loaded (a Python app's page draws before it is);
    // un-awaited on purpose
    const root = this.domElement.renderRoot
    void UI.load()
      .then(() => UI.styles.adoptPageSheetsInto(root))
      .catch((error: unknown) => console.error(error))
    return mounted
  }

  /**
   * The thing we draw is drawn HERE now:
   * - if it was moving, it glides here (`Glides`)
   * - the screen knows this element draws it, while we're on the page (`watchOnScreen()`)
   */
  @E.onChange("currentThing")
  protected onThingDrawn(thing: Thing | undefined) {
    this.drawnThing = thing
    if (thing) Glides.drawn(thing, this.domElement)
    if (this.domElement.isConnected) this.watchOnScreen()
  }

  ////////////////
  // ## Dragging (epic `outline-spell` P28)
  ////////////////

  /** The list holding our thing, e.g. a card's pile -- `undefined` if none holds it. */
  private get ownerList(): object | undefined {
    const thing = this.currentThing as Record<string, unknown> | undefined
    const owner = this.typeProperties.find((property) => property.reference === "owner")
    const list = owner && thing?.[owner.name]
    return list && typeof list === "object" ? list : undefined
  }

  /**
   * The project's stylesheet reaches inside us, as a shadow root otherwise wouldn't let it (epic `language`, Q13).
   * - After our type's own, so a person's rule wins a tie;  `UI.styles` keeps it when it adopts its own again.
   * - An app draws in its children, where the project's styles already reach.
   */
  private adoptProjectStyles(): void {
    const { entry, domElement } = this
    const sheet = entry?.core.projectSheet()
    if (!sheet || drawsInItsChildren(entry!.Class)) return
    const root = domElement.renderRoot
    if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
  }

  /**
   * Can our thing be dragged now?  The ONE answer, the core's (`core.isAble()`, epic `debut` P27):
   * - its type says so, `draggable`, or its `- on drag:` implies it, or its list's `its cards are draggable when ...`
   * - its own condition, `- draggable when it is face up`, says yes
   * - and its list will give it up, by the list's own rules (`can give up`):
   *   e.g. a tableau's face-up card, the discards' last card -- never a card of a list that never lets go
   * - Followed:  a card turned face up becomes draggable at once.
   */
  @E.cssState("draggable")
  get isDraggable(): boolean {
    const thing = this.currentThing
    const list = this.ownerList
    if (!thing || !list) return false
    return !!this.entry?.core.isAble(thing, "draggable", list)
  }

  /**
   * Does a click do something to our thing now?  It's clickable (`when clicked`, a double click, or
   * `clickable`, by its condition if it has one), or selectable;  it shows the pointer cursor (`STATES_CSS`), and the
   * grab cursor once draggable.
   * - A click its thing hands up (`pass event`) to its list isn't counted:  the list's element shows it instead.
   */
  @E.cssState("clickable")
  get isClickable(): boolean {
    const thing = this.currentThing
    const core = this.entry?.core
    if (!thing || !core) return false
    return core.isAble(thing, "clickable") || core.isAble(thing, "selectable")
  }

  /**
   * Is our thing's drawing our children (an app's), rather than in our shadow root (a page's, a view's)?
   * - So the editor's "Drag something here" hint asks if an APP drew nothing (`.EmptyAppPrompt`):
   *   a page with no children has its whole drawing in its shadow root, out of CSS's sight (epic `language` T77).
   */
  @E.cssState("draws-in-children")
  get isDrawingInChildren(): boolean {
    return !!this.currentThing && !!this.entry && drawsInItsChildren(this.entry.Class)
  }

  ////////////////
  // ## Laying out as its drawing
  ////////////////

  /**
   * Do we lay out as our drawing, with no box of our own (`:state(lays-out-as-drawing)`, `display: contents`)?
   * - So what a view draws takes part in the layout around it, as a Spell UI element's drawing does:
   *   the `<card>` an entity card draws is a card of the `<cards columns="2">` around it, two to a row;
   *   the `<segment height="fluid">` a panel draws fills its column.
   * - Yes for a plain view drawing ONE element (`drawnElements`).
   * - No for a view whose box does something, as it did before:
   *   - an app's or a page's, which draws in its children
   *   - a viewable list's (it glows as things are dragged over it, and shows where they'd go)
   *   - an item of one (it glides from list to list, is dragged, dims while carried)
   *   - a thing people may drag or select (its outline)
   *   - a drawing of no element, or of several:  one box still holds them, as before
   * - Not one its own `style` gives a `display` (`style="display: block"`):  read without styling the page, so parts
   *   climbing past us (`letsPartsThrough()`) need no style recalculation.
   *   - A stylesheet's rule giving its tag a `display` still wins its LAYOUT (`STATES_CSS`), but not the climb:
   *     parts inside it climb past it as if it had no box.
   */
  @E.cssState("lays-out-as-drawing")
  get laysOutAsDrawing(): boolean {
    const thing = this.currentThing
    const core = this.entry?.core
    if (!thing || !core || this.drawnElements !== 1) return false
    const ownDisplay = this.domElement.style.display
    if (ownDisplay && ownDisplay !== "contents") return false
    if (this.isDrawingInChildren || "items" in thing || this.ownerList || this.isListItem) return false
    return !core.isAble(thing, "draggable") && !core.isAble(thing, "selectable")
  }
  /**
   * Do we keep a box of our own, a view drawing something (`:state(keeps-its-box)`)?
   * - Then, in a row, we share it with the rest of the row (`KEEPS_ITS_BOX_IN_A_ROW`, epic `editor` P50, Q102).
   * - No for an app or a page, which draw in their children.
   */
  @E.cssState("keeps-its-box")
  get keepsItsBox(): boolean {
    return !!this.currentThing && !this.isDrawingInChildren && !this.laysOutAsDrawing
  }

  /**
   * Are we an item a viewable list's element draws, as its children (its `<game-chip>`s)?  Set once mounted.
   * - Its children, or inside what its `to draw each item` wraps each in:  the first view element above us in our
   *   light DOM is the list's.
   */
  @E.state private accessor isListItem = false

  /** Is the first view element above us, in our light DOM, a viewable list's?  Read from the DOM. */
  private findIfListItem(): boolean {
    for (let at = this.domElement.parentElement; at; at = at.parentElement) {
      const view = SpellElement.componentOf(at)
      if (view) return !!view.currentThing && "items" in view.currentThing
    }
    return false
  }

  /** How many elements our shadow root draws at its top:  `countDrawnElements()` keeps it. */
  @E.state private accessor drawnElements = 0

  /** Keep `drawnElements` as our drawing changes. */
  private countDrawnElements() {
    const root = this.domElement.renderRoot
    const count = () => {
      this.drawnElements = root.children.length
    }
    count()
    const observer = new MutationObserver(count)
    observer.observe(root, { childList: true })
    this.domElement.addReleaseCallback(() => observer.disconnect())
  }

  /**
   * Parts inside us climb past us to their owner while we have no box (`SeeThroughElement`):
   * the `<ui-card>` we draw finds the `<ui-cards>` around us.
   * - Reads `laysOutAsDrawing`, untracked, never our computed `display`:  a climb comes in the middle of drawing, where
   *   `getComputedStyle()` forces a style recalculation every time -- hundreds of them drawing a page of status pills.
   * - It changing re-resolves the parts inside us (`onLayoutChanged()`).
   */
  letsPartsThrough(): boolean {
    return untrack(() => this.laysOutAsDrawing)
  }

  /** We stopped or started laying out as our drawing:  the parts inside us find their owners again. */
  @E.onChange("laysOutAsDrawing")
  protected onLayoutChanged() {
    const { domElement } = this
    E.afterSolidUpdate(() => E.PartContext.refreshInside(domElement))
  }

  /** May things be dropped on our list?  Its type says `droppable`, or its `- on card dropped:` implies it. */
  get isDroppable(): boolean {
    const list = this.currentThing
    return !!list && "items" in list && !!this.entry?.core.isAble(list, "droppable")
  }

  /** Is it being dragged now? */
  @E.cssState("dragging")
  @E.state
  accessor isDragging = false

  /**
   * A press on a draggable thing:  a drag, if it moves -- see `Dragging`.
   * - Not one in a control inside it, e.g. a task's title field or checkbox:  that press is the control's.
   * - Not a Control-click on a Mac:  that's a right click, its menu's (`contextmenu`), never a drag as well.
   * - In a list people may reorder (`its items can be reordered`), what's carried stays where it is, dimmed:
   *   our thing, or every selected one if it's selected -- see `carriedElements()`.
   */
  @E.on("pointerdown")
  protected onPointerDown(event: PointerEvent) {
    if (!this.isDraggable || event.button !== 0 || this.isInAControl(event)) return
    if (event.ctrlKey && IS_MAC) return
    const onDrop = (target: HTMLElement | undefined) => this.dropOn(target)
    const onCancel = () => this.sendToThing("drag-cancelled")
    if (!SpellElement.reorders(this.ownerList)) return void new Dragging(this.domElement, event, { onDrop, onCancel })
    new Dragging(this.domElement, event, { onDrop, onCancel, carried: this.carriedElements(), follows: false })
  }

  /**
   * Our drag starts:  our thing hears `- on drag:` (Q43), as it lifts.
   * - What's carried with it in a reordered list is dimmed meanwhile.
   */
  @E.on("dragstart")
  protected onDragStart(event: DragEvent) {
    // ours, not a card's within us:  the events bubble;  nor a drag inside our drawing, which reaches us retargeted
    if (event.composedPath()[0] !== this.domElement) return
    this.isDragging = true
    this.sendToThing("drag")
    const drag = Dragging.current
    if (drag && !drag.follows) for (const element of drag.carried) SpellElement.componentOf(element)!.isLifted = true
  }

  @E.on("dragend")
  protected onDragEnd(event: DragEvent) {
    if (event.composedPath()[0] !== this.domElement) return
    this.isDragging = false
    for (const element of this.domElement.parentElement?.children ?? []) {
      const component = SpellElement.componentOf(element)
      if (component) component.isLifted = false
    }
  }

  ////////////////
  // ## Dropping (epic `outline-spell` P28)
  ////////////////

  /** Will we take what's being dragged over us now?  We glow while we will (`STATES_CSS`). */
  @E.cssState("accepting-drop")
  @E.state
  accessor isAcceptingDrop = false

  @E.on("dragenter")
  protected onDragEnter(event: DragEvent) {
    if (this.takesFiles(event)) return this.filesCameOver(event)
    if (event.target !== this.domElement) return
    this.isAcceptingDrop = this.takesDrag()
    const thing = this.dragOffer()
    if (!thing) return
    this.draggedOver = thing
    this.sendPageEvent("dragged-over-event", this.overDetail(thing, event))
    this.whileRunning = this.handlerFor("while", "DraggedOver", thing)
    if (this.whileRunning)
      this.runHandler(() => this.entry!.core.startWhile(this.currentThing!, this.whileRunning!, thing))
    const over = this.handlerFor("when", "DraggedOver", thing)
    if (over) this.runHandler(() => this.entry!.core.runHandler(this.currentThing!, over, thing))
  }

  @E.on("dragleave")
  protected onDragLeave(event: DragEvent) {
    if (this.takesFiles(event)) return this.filesWentOut()
    if (event.target !== this.domElement) return
    this.isAcceptingDrop = false
    this.endDragOver("left")
  }

  /**
   * Dropped on us:  what `while a card is dragged over it` set is put back.
   * - A drop we take runs `when a card is dropped on it` next (`dropOn()`);  one we don't, `... dragged out of it`.
   */
  @E.on("drop")
  protected onDrop(event: DragEvent) {
    if (this.takesFiles(event)) return this.filesDropped(event)
    if (event.target !== this.domElement) return
    this.endDragOver(this.isAcceptingDrop ? "taken" : "left")
    this.isAcceptingDrop = false
    this.placeDrop()
  }

  /** The thing the program heard is dragged over us (`when a card is dragged over it`), till it hears it's gone. */
  private draggedOver: object | undefined

  /** Our `while ... dragged over it` handler running for it, e.g. `whileCardDraggedOver` -- see `onDragEnter()`. */
  private whileRunning: string | undefined

  /**
   * The thing dragged over us has gone:  what our `while` handler set is put back,
   * then, if it `left`, the program hears `when a card is dragged out of it`.
   * - `taken`:  dropped on us, and we took it:  `when a card is dropped on it` is next instead.
   */
  private endDragOver(how: "left" | "taken") {
    const thing = this.draggedOver
    const list = this.currentThing
    const ending = this.whileRunning
    this.draggedOver = this.whileRunning = this.lastOver = undefined
    this.overAgain.cancel()
    if (!thing || !list) return
    if (how === "left") this.sendPageEvent("dragged-out-event", { thing, list })
    if (ending) this.runHandler(() => this.entry!.core.endWhile(list, ending))
    const out = how === "left" && this.handlerFor("when", "DraggedOutOf", thing)
    if (out) this.runHandler(() => this.entry!.core.runHandler(list, out, thing))
  }

  /**
   * The thing being dragged over us (`Dragging.current`), if we're a list it may be dropped on:
   * our type says `droppable` (`isDroppable`), and it's not from us.
   * - Whether we'd TAKE it is our rules' call, after:  see `takesDrag()`.
   */
  private dragOffer(): object | undefined {
    const dragged = Dragging.current?.element
    const thing = dragged && SpellElement.thingOf(dragged)
    const list = this.currentThing
    if (!thing || !list || !("items" in list) || !this.isDroppable) return undefined
    const component = (dragged as Partial<E.DOMElement>).component
    return component instanceof SpellElement && component.ownerList === list ? undefined : thing
  }

  /**
   * Would we take the thing being dragged over us?
   * - Only one we're offered (`dragOffer()`), then by our own rules:  `can take a card if: ...` (`core.canTake()`).
   */
  takesDrag(): boolean {
    const thing = this.dragOffer()
    const list = this.currentThing
    return !!thing && !!list && !!this.entry?.core.canTake(list, thing)
  }

  /**
   * Our list's drag handler for `thing`, e.g. `whenCardDroppedOn` for `- when a card is dropped on it:`
   * (spell-parser's `DragHandler`) -- `undefined` if it has none.
   * - `when` or `while`, then the moment:  `whileCardDraggedOver` for `- while a card is dragged over it:`.
   * - The thing's own type's first, then each type above it:  a joker runs `when a card ...` too,
   *   and every thing `when something ...` (`whenThingDroppedOn`).
   */
  private handlerFor(timing: "when" | "while", moment: DragMoment, thing: object): string | undefined {
    const list = this.currentThing as Record<string, unknown> | undefined
    if (!list) return undefined
    for (let Class: Function = thing.constructor; Class?.name; Class = Object.getPrototypeOf(Class)) {
      const method = `${timing}${Class.name}${moment}`
      if (typeof list[method] === "function") return method
    }
    return undefined
  }

  /**
   * Run a drag handler through our program's core, `run`:  where the program runs, Python's too (`core.remote`).
   * - The program's own code:  a throw, or a promise that fails, goes to its console, and the drag goes on.
   * - At once, outside the queue:  a drag's moves and a `while` keep up with the mouse, even during a deal
   *   (epic `language`, J3).  What a person PRESSES goes through it:  `runPressed()`.
   */
  private runHandler(run: () => unknown) {
    void this.entry?.core.meanwhile(run)
  }

  /**
   * Our thing, dropped on `target`, a viewable list's element.
   * - A drop among a reordered list's items (`placeDrop()`):
   *   the list's `when a task is dropped on it:` runs for each item it put in place (`heardPlaced()`), and that's all.
   * - Only when the list takes it (`takesDrag()`):  else it slides back, and our thing hears `- on drag cancelled:`
   *   (Q47);  the program hears nothing else of it.
   * - Taken, the list's element sends the page `ui-dropped` first, whichever way the program hears it (P67).
   * - The list's `when a card is dropped on it:` runs, if it has one (`handlerFor()`).
   * - Else the program hears `<thing>-drop`, e.g. `card-drop`,
   *   in its own language (core's `drop-event` message):  a Spanish program hears `soltar-carta`.
   *   - Its details name the thing by its type, and the list by each of its types up to its family's:
   *     `{ card, tableau, pile }`, so `on card drop with a card and a pile` gets both.
   *   - A program running elsewhere hears it there (`core.remote`), and decides there.
   * - Nobody listening:  it moves there, if the lists' rules let it (`core.move()`).
   */
  private dropOn(target: HTMLElement | undefined) {
    const component = (target as Partial<E.DOMElement> | undefined)?.component
    if (component instanceof SpellElement && component.placed) return component.heardPlaced()
    const list = component instanceof SpellElement && component.takesDrag() ? component.currentThing : undefined
    const thing = this.currentThing
    const { entry } = this
    if (!list) return this.sendToThing("drag-cancelled")
    if (!thing || !entry) return
    ;(component as SpellElement).sendPageEvent("dropped-event", { thing, list })
    const dropped = (component as SpellElement).handlerFor("when", "DroppedOn", thing)
    if (dropped) return entry.core.runPressed(list, dropped, () => entry.core.runHandler(list, dropped, thing))
    const name = SpellElement.instanceName(thing.constructor)
    const details: Record<string, object> = { [name]: thing }
    for (
      let Class = list.constructor;
      Class && !BASE_LIST_NAMES.has(Class.name);
      Class = Object.getPrototypeOf(Class)
    ) {
      details[SpellElement.instanceName(Class)] ??= list
    }
    const event = entry.core.message("drop-event", { thing: kebabCase(name) })
    if (entry.core.remote) return entry.core.remote.trigger(event, details)
    entry.core.runPressed(thing, event, () => {
      const heard = entry.core.trigger(event, details)
      return heard.length ? Promise.all(heard) : entry.core.move(thing, list)
    })
  }

  ////////////////
  // ## Page events (epic `language` P67)
  ////////////////

  /**
   * Tell the page, in the program's language:  `ui-dragged-over`, Spanish `arrastrado-sobre` (core's messages).
   * - Out of our shadow root, bubbling, so a page script hears it on any element around us.
   * - Never cancelable:  like the program's handlers, they tell, they never decide.
   */
  private sendPageEvent(key: PageEventKey, detail: object) {
    const core = this.entry?.core
    if (!core) return
    this.domElement.dispatchEvent(new CustomEvent(core.message(key), { bubbles: true, composed: true, detail }))
  }

  /** `ui-dragged-over`'s detail:  the thing, our list, and where the pointer is on the page. */
  private overDetail(thing: object, event: DragEvent): OverDetail {
    return { thing, list: this.currentThing!, x: event.clientX, y: event.clientY }
  }

  /** The latest move over us, for the next `ui-dragged-over`. */
  private lastOver: DragEvent | undefined

  /**
   * One more `ui-dragged-over` while the thing moves over us, 100ms after the move that asks:
   * however many moves come in between, ONE, with the latest place (Q77).
   * - A leave or a drop cancels a pending one (`endDragOver()`), so nothing comes after `ui-dragged-out`.
   */
  private readonly overAgain = new E.Queued({ when: afterTheLimit, run: () => this.sendOverAgain() })

  private sendOverAgain() {
    const thing = this.draggedOver
    if (thing && this.lastOver) this.sendPageEvent("dragged-over-event", this.overDetail(thing, this.lastOver))
  }

  ////////////////
  // ## Files from the desktop (epic `language` P67, Q78)
  ////////////////

  /**
   * Are files from the desktop dragged over us, and do we take them?
   * - Only a view with a file or folder line (`when a file is dropped on it:` ...), or a rule for them
   *   (`can take a file when:`, `canTakeFile()`;  epic `language` I167):
   *   anywhere else the page is left alone, and the browser does what it always does.
   * - Never one of Spell's own drags, which hold no files.
   * - The innermost view that takes them, of views inside each other:  the browser's events bubble out to the rest.
   * - Not for a program running elsewhere (Python):  a page's file can't reach it.
   */
  private takesFiles(event: DragEvent): boolean {
    if (FILES_HEARD.has(event) || !DroppedFiles.hasFiles(event) || !this.currentThing) return false
    // a program running elsewhere (Python):  a page's file can't reach it
    if (this.entry?.core.remote) return false
    const takes =
      FILE_HANDLERS.some(([timing, item, moment]) => this.fileHandlerFor(timing, item, moment)) ||
      FILE_RULES.some((rule) => this.hasMethod(rule))
    if (takes) FILES_HEARD.add(event)
    return takes
  }

  /**
   * Our view's handler for a desktop file or folder, e.g. `whenFileDroppedOn` -- `undefined` if it has none.
   * - The parser names it `File` or `Folder` in every language (`DragHandler`).
   * - Never `when something ...`:  `something` doesn't hear desktop files.
   */
  private fileHandlerFor(timing: "when" | "while", item: "File" | "Folder", moment: DragMoment): string | undefined {
    const method = `${timing}${item}${moment}`
    return this.hasMethod(method) ? method : undefined
  }

  /** Does our view have the method `name`? */
  private hasMethod(name: string): boolean {
    return typeof (this.currentThing as Record<string, unknown> | undefined)?.[name] === "function"
  }

  /**
   * Does our view's rule take what was dropped (`can take a file when:`, `canTakeFile(file)`;  epic `language` I167)?
   * - Yes with no rule;  a rule that throws says no, on the program's console.
   * - Asked once it's dropped:  while it's dragged the browser shows only how many and their kinds.
   */
  private takesDropped(rule: (typeof FILE_RULES)[number], dropped: unknown): boolean {
    if (!this.hasMethod(rule)) return true
    try {
      return !!(this.currentThing as unknown as Record<string, (item: unknown) => unknown>)[rule]!(dropped)
    } catch (error) {
      this.entry?.core.console.error(error)
      return false
    }
  }

  /** Are files from the desktop over us now?  We glow while they are (`STATES_CSS`), as for a card. */
  private filesOver: DragEvent | undefined

  /** Ends the files' visit when they've been gone 100ms:  coming back sooner counts as never having left (Q77). */
  private filesGone: E.CancelablePromise<void> | undefined

  /**
   * Files come over us, or move:  the browser is told we want the drop, so it never opens the file in the tab.
   * - The first time:  `while a file is dragged over it:`, `when a file is dragged over it:`, `ui-file-dragged-over`.
   * - After that:  `ui-file-dragged-over` again, at most every 100ms (`overAgain`).
   */
  private filesCameOver(event: DragEvent) {
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
    this.filesGone?.cancel()
    this.filesGone = undefined
    const wasOver = !!this.filesOver
    this.filesOver = event
    if (wasOver) return this.filesOverAgain.ask()
    this.isAcceptingDrop = true
    const view = this.currentThing!
    const files = this.fileDragDetail(event)
    this.filesWhile = this.fileHandlerFor("while", "File", "DraggedOver")
    if (this.filesWhile) this.runHandler(() => this.entry!.core.startWhile(view, this.filesWhile!, files))
    const over = this.fileHandlerFor("when", "File", "DraggedOver")
    if (over) this.runHandler(() => this.entry!.core.runHandler(view, over, files))
    this.sendPageEvent("file-dragged-over-event", files)
  }

  /** Our `while a file is dragged over it:` running, put back as the files leave or land. */
  private filesWhile: string | undefined

  /** One more `ui-file-dragged-over` while files move over us, with the latest place. */
  private readonly filesOverAgain = new E.Queued({
    when: afterTheLimit,
    run: () => this.filesOver && this.sendPageEvent("file-dragged-over-event", this.fileDragDetail(this.filesOver))
  })

  /**
   * A file drag's detail, as `<ui-uploader>`'s:  how many, their kinds, and where the pointer is.
   * - The same shape every time, the first `ui-file-dragged-over` and the repeats alike.
   */
  private fileDragDetail(event: DragEvent) {
    return { ...DroppedFiles.dragDetail(event, FILE_VIA), x: event.clientX, y: event.clientY }
  }

  /** The browser says the files left us, or a thing inside us:  over, unless they come back within 100ms. */
  private filesWentOut() {
    if (!this.filesOver) return
    this.filesGone?.cancel()
    this.filesGone = E.after(FILES_LINGER, () => this.endFilesOver("left"))
  }

  /**
   * The files' visit is over:  what `while a file is dragged over it` set goes back;
   * `left`, `when a file is dragged out of it:` runs and the page hears `ui-file-dragged-out`.
   */
  private endFilesOver(how: "left" | "taken") {
    const event = this.filesOver
    const ending = this.filesWhile
    const view = this.currentThing
    this.filesOver = this.filesWhile = undefined
    this.filesGone?.cancel()
    this.filesGone = undefined
    this.filesOverAgain.cancel()
    this.isAcceptingDrop = false
    if (!event || !view) return
    if (ending) this.runHandler(() => this.entry!.core.endWhile(view, ending))
    if (how !== "left") return
    const files = { count: 0, kinds: [], via: FILE_VIA }
    const out = this.fileHandlerFor("when", "File", "DraggedOutOf")
    if (out) this.runHandler(() => this.entry!.core.runHandler(view, out, files))
    this.sendPageEvent("file-dragged-out-event", files)
  }

  /**
   * Files dropped on us:  read while the drop lasts, folders walked, then each heard (`heardDrop()`).
   * - The browser never opens them in the tab.
   */
  private filesDropped(event: DragEvent) {
    event.preventDefault()
    this.endFilesOver("taken")
    const items = DroppedFiles.itemsOf(event.dataTransfer)
    void DroppedFiles.arrivalFromDrop(items, FILE_VIA)
      .then((arrival) => this.heardDrop(arrival))
      .catch((error) => E.Warnings.warn(this.domElement.localName, "couldn't read what was dropped", error))
  }

  /**
   * What a drop gave, heard by our lines and sent to the page, as `<ui-uploader>` sends it (`DroppedFiles`):
   * - each folder:  `when a folder is dropped on it:` with `the folder` (its name, path, files, entry), and
   *   `ui-folder-dropped`;  then each file in it, as below, unless the folder's line took it
   * - each file:  `when a file is dropped on it:` with `the file`, the browser's own, and `ui-file-dropped`
   * - A file or folder our rule turns away (`can take a file when:`) is left out:  no line, no event.
   */
  private heardDrop({ files, folders }: Arrival<typeof FILE_VIA>) {
    const view = this.currentThing
    const core = this.entry?.core
    if (!view || !core) return
    const fileLine = this.fileHandlerFor("when", "File", "DroppedOn")
    const folderLine = this.fileHandlerFor("when", "Folder", "DroppedOn")
    const each = [...files]
    for (const folder of folders) {
      const detail = DroppedFiles.folderDetail(folder, FILE_VIA)
      if (!this.takesDropped("canTakeFolder", detail)) continue
      this.sendPageEvent("folder-dropped-event", detail)
      if (folderLine) core.runPressed(view, folderLine, () => core.runHandler(view, folderLine, detail))
      else each.push(...folder.files)
    }
    for (const file of each) {
      if (!this.takesDropped("canTakeFile", file.file)) continue
      this.sendPageEvent("file-dropped-event", DroppedFiles.fileDetail(file, FILE_VIA))
      if (fileLine) core.runPressed(view, fileLine, () => core.runHandler(view, fileLine, file.file))
    }
  }

  ////////////////
  // ## Element events, carried to the program (epic `language` P67, r32)
  ////////////////

  /**
   * While we're on the page:
   * - the program's live values and its mouse and keys are kept up to date (`noteInput()`)
   * - the screen knows this element draws our thing (`watchOnScreen()`)
   * - our Spell UI elements' events are carried to the program (`carryElementEvents()`)
   * - ONE `@E.whileConnected` for all three on purpose:  each is an effect, and runs again as a moved element comes
   *   back on the page (a second one made a Solitaire move run 4 more;  epic `solid-2-final` I80).
   */
  @E.whileConnected
  protected whileOnPage() {
    this.noteInput()
    this.watchOnScreen()
    const stopCarrying = this.carryElementEvents()
    return () => {
      stopCarrying()
      this.stopWatchingScreen?.()
      this.stopWatchingScreen = undefined
      this.releaseInput()
    }
  }

  /**
   * The screen knows this element draws our thing:  so `its visible width` measures it, and
   * `- when it comes on screen:` reaches it (epic `solid-2-final` P35, the core's `screen.ts`).
   * - Again as our thing changes (`onThingDrawn()`);  forgotten as we leave the page (`whileOnPage()`).
   */
  private watchOnScreen(): void {
    this.stopWatchingScreen?.()
    this.stopWatchingScreen = undefined
    const core = this.entry?.core
    const thing = this.drawnThing
    if (!core?.screen || !thing || core.remote) return
    this.stopWatchingScreen = core.screen.watch(thing, this.domElement)
  }

  /**
   * The events of the Spell UI elements in our drawing, carried into the program's event chain (core's `send()`):
   * our thing hears them first, then the lists holding it, then the app.
   * - `ui-uploading` goes as `uploading`:  `when uploading:` hears it, `onUploading()`.
   * - Its detail comes along, its params, and the page's event itself (`pageEvent`):
   *   `cancel uploading` cancels that too, at once (core's `SentEvent.cancel()`), so nothing is posted.
   * - The innermost view hears it:  a view around it leaves it alone (`ELEMENT_EVENTS_HEARD`).
   * - Which events:  `BRIDGED_EVENTS`, the uploader's today;  any element's event works the same, once it's listed.
   *   - By every name the page gives them:  a Spanish `<es-cargador-archivos>` sends `es-subiendo` for
   *     `ui-uploading`, heard as `uploading` all the same (`bridgedEventNames()`;  epic `language` I168).
   * - NOT for a program running elsewhere (Python's core has no `send()` yet):  its page hears them as before.
   * - Returns what stops it:  `whileOnPage()` calls it as we come on the page.
   */
  private carryElementEvents(): () => void {
    const { domElement } = this
    const names = bridgedEventNames()
    const carry = (event: Event) => this.carryElementEvent(event, names.get(event.type) ?? event.type)
    for (const name of names.keys()) domElement.addEventListener(name, carry)
    return () => {
      for (const name of names.keys()) domElement.removeEventListener(name, carry)
    }
  }

  /**
   * One element event, carried:  see `carryElementEvents()`;  and the uploader's own lines (`heardUploader()`).
   * - `canonical`:  its name in English, `ui-uploading` for a Spanish `es-subiendo`.
   */
  private carryElementEvent(event: Event, canonical: string) {
    const view = this.currentThing
    const core = this.entry?.core
    if (!view || !core || core.remote || ELEMENT_EVENTS_HEARD.has(event) || !(event instanceof CustomEvent)) return
    // a view's own page events (`ui-file-dropped`, `sendPageEvent()`):  the page's, never the program's again
    if (SpellElement.componentOf(event.composedPath()[0] as Element) instanceof SpellElement) return
    ELEMENT_EVENTS_HEARD.add(event)
    const name = canonical.replace(/^ui-/, "")
    const detail = (event.detail ?? {}) as Record<string, unknown>
    // handlers that don't wait have run by the time it returns:  a cancel is in the page's event already
    void core.send(view, name, { ...detail, pageEvent: event }).catch((error) => core.console.error(error))
    this.heardUploader(name, detail, event)
  }

  /** How many files of the upload going on haven't answered yet:  `while uploading` ends at none. */
  private filesUploading = 0

  /**
   * The uploader's own lines, on our thing:
   * - `while uploading:` starts as the upload does, unless something cancelled it, and what it set goes back
   *   once every file has posted or failed (`whileUploading()`)
   * - `when a file is uploaded:`, `when a file fails to upload:`, once per file, with `the file`
   *   (`whenFileUploaded(file)`, `whenFileFailsToUpload(file)`:  handed in by place, as the drag lines are)
   */
  private heardUploader(name: string, detail: Record<string, unknown>, event: Event) {
    const view = this.currentThing as Record<string, unknown>
    const core = this.entry!.core
    if (name === "uploading") {
      if (event.defaultPrevented || typeof view.whileUploading !== "function") return
      this.filesUploading = Array.isArray(detail.files) ? detail.files.length : 1
      return this.runHandler(() => core.startWhile(view, "whileUploading"))
    }
    if (name !== "uploaded" && name !== "upload-failed") return
    const line = name === "uploaded" ? "whenFileUploaded" : "whenFileFailsToUpload"
    if (typeof view[line] === "function") this.runHandler(() => core.runHandler(view, line, detail.file))
    if (this.filesUploading > 0 && --this.filesUploading === 0) {
      this.runHandler(() => core.endWhile(view, "whileUploading"))
    }
  }

  ////////////////
  // ## Reordering (epic `outline-spell` P30)
  ////////////////

  /** Is our thing carried in a drag that leaves it where it is, dimmed (`STATES_CSS`)?  `:state(lifted)`. */
  @E.cssState("lifted")
  @E.state
  accessor isLifted = false

  /** Is what's dragged over us going in somewhere among our items?  `:state(placing)`. */
  @E.cssState("placing")
  @E.state
  accessor isPlacing = false

  /**
   * Where the line showing where dragged items go is, in pixels from our top (or left, for a row) -- none:  no line.
   * - None for a list reordered immediately:  the items move as the pointer does, so they show where they go.
   */
  @E.state private accessor dropLineAt: number | undefined = undefined

  /** Do our items lie in a row, so the line stands up between two of them? */
  @E.state private accessor isRow = false

  /** The item of ours the dragged ones would go before, at the line -- `undefined` for our end. */
  private placeBefore: object | undefined

  /** The wait before the dragged items move to the line, while the pointer rests there. */
  private placing: (Promise<unknown> & { cancel(): void }) | undefined

  /** Our items as they were before a move here, noted where they were:  they glide as our children change. */
  private gliding: object[] | undefined

  /** The things the last drop on us put in place:  the dropped item's `dropOn()` hears them, then forgets. */
  private placed: object[] | undefined

  /** The line, while one shows:  a part, `drop-line` (`STATES_CSS`). */
  private get dropLine(): JSX.Element {
    const at = this.dropLineAt
    if (at === undefined) return null
    return (
      <div
        part="drop-line"
        class={this.isRow ? "row" : undefined}
        style={{ [this.isRow ? "left" : "top"]: `${at}px` }}
      />
    )
  }

  /**
   * How many seconds the pointer rests before dragged items move to the line.
   * - Our element's `move-delay`, else our type's `its items can be reordered after ... seconds`.
   * - `undefined` if our items can't be reordered.
   */
  private get secondsBeforeMoving(): number | undefined {
    const said = (this.currentThing?.constructor as { reorderItemsAfter?: number } | undefined)?.reorderItemsAfter
    if (said === undefined) return undefined
    const written = this.moveDelay as number | undefined
    return typeof written === "number" && Number.isFinite(written) ? written : said
  }

  /**
   * The things being dragged that would go in among our items:  `undefined` unless our items can be reordered.
   * - From us, or from another list of ours that will give them up, if we take them (`takesDrag()`).
   */
  private get placeOffer(): object[] | undefined {
    const drag = Dragging.current
    if (!drag || this.secondsBeforeMoving === undefined) return undefined
    const things = drag.carried.map((element) => SpellElement.thingOf(element)).filter((thing) => !!thing) as object[]
    const list = this.currentThing as Iterable<unknown> | undefined
    const ours = !!list && things.every((thing) => [...list].includes(thing))
    return ours || this.takesDrag() ? things : undefined
  }

  /**
   * The pointer moved over us:  where would the dragged items go?  A new place restarts the wait.
   * - The thing the program heard come over us:  `ui-dragged-over` again, at most every 100ms (`overAgain`, P67).
   * - Files from the desktop:  their own (`filesCameOver()`).
   */
  @E.on("dragover")
  protected onDragOver(event: DragEvent) {
    if (this.takesFiles(event)) return this.filesCameOver(event)
    if (event.target !== this.domElement) return
    if (this.draggedOver) {
      this.lastOver = event
      this.overAgain.ask()
    }
    const things = this.placeOffer
    if (!things) return this.stopPlacing()
    // where the dragged item would be, held where it was pressed:  not the pointer itself
    const held = Dragging.current?.heldBoxAt(event.clientX, event.clientY) ?? new DOMRect(event.clientX, event.clientY)
    const place = this.placeAt(held, things)
    // the same place:  nothing changes, so the line stays put and the wait goes on
    if (this.isPlacing && place.before === this.placeBefore) return
    const delay = this.secondsBeforeMoving ?? 0
    this.isPlacing = true
    this.placeBefore = place.before
    this.isRow = place.isRow
    this.placing?.cancel()
    // where they are already, e.g. as the drag starts:  nothing to move, and no line
    if (this.hasThere(things, place.before)) return void (this.dropLineAt = undefined)
    this.dropLineAt = delay > 0 ? place.at : undefined
    this.placing = E.after(delay, () => this.moveHere(things))
    // a wait already over:  `after()` rejects as it's canceled, which nothing needs to hear
    this.placing.catch(() => {})
  }

  @E.on("dragleave")
  protected onPlacingLeft(event: DragEvent) {
    if (event.target === this.domElement) this.stopPlacing()
  }

  /** Dropped on us while placing:  the dragged items move to the line now, and the dropped item hears it (`dropOn()`). */
  private placeDrop() {
    const things = this.isPlacing ? this.placeOffer : undefined
    if (things && !this.hasThere(things, this.placeBefore)) this.moveHere(things)
    this.placed = things
    this.stopPlacing()
  }

  /** The dropped item heard what the drop put in place:  our `when a task is dropped on it` runs for each. */
  private heardPlaced() {
    const things = this.placed ?? []
    this.placed = undefined
    const list = this.currentThing
    for (const thing of things) {
      const dropped = this.handlerFor("when", "DroppedOn", thing)
      if (list && dropped) this.runHandler(() => this.entry!.core.runHandler(list, dropped, thing))
    }
  }

  /**
   * Move `things` to the line, through the program's core:  where the program runs, Python's too.
   * - Every item glides to its new place, once our children are drawn again (`numberItems()`).
   */
  private moveHere(things: object[]) {
    const list = this.currentThing
    if (!list || !this.entry) return
    const before = this.placeBefore
    this.gliding = [...(list as Iterable<object>)]
    Glides.noteForLater(this.gliding)
    this.runHandler(() => this.entry!.core.moveBefore(list, things, before))
    this.dropLineAt = undefined
  }

  /** Are `things` already just before `before` among our items, in that order (at our end, for none)? */
  private hasThere(things: object[], before: object | undefined): boolean {
    const items = [...((this.currentThing ?? []) as Iterable<object>)]
    const at = before === undefined ? items.length : items.indexOf(before)
    const there = items.slice(at - things.length, at)
    return at >= things.length && there.every((item, index) => item === things[index])
  }

  /** No more placing:  the line goes, and the wait stops. */
  private stopPlacing() {
    this.placing?.cancel()
    this.placing = undefined
    this.placeBefore = undefined
    this.dropLineAt = undefined
    this.isPlacing = false
  }

  /**
   * Where the `carried` things go among our items, and where the line shows, when dragged to `held`:
   * the box the dragged item would fill.
   * - An item swaps sides with them once `held` covers half of it, as a sortable list does.
   * - They go before the first of our other items whose middle is past `held`'s edge:
   *   - its leading edge, for an item before the carried ones
   *   - its trailing edge, for one after them
   * - After our last item, if none is.
   * - Down a column, or along a row:  whichever our first two items' places say.
   */
  private placeAt(held: DOMRect, carried: object[]): { before: object | undefined; at: number; isRow: boolean } {
    const host = this.domElement.getBoundingClientRect()
    const items = [...this.domElement.children].filter((child) => SpellElement.thingOf(child) !== undefined)
    const boxes = items.map((item) => SpellElement.layoutBox(item))
    const isRow =
      boxes.length > 1 && Math.abs(boxes[1]!.left - boxes[0]!.left) > Math.abs(boxes[1]!.top - boxes[0]!.top)
    const [start, end, origin] = isRow
      ? (["left", "right", host.left] as const)
      : (["top", "bottom", host.top] as const)
    const firstCarried = items.findIndex((item) => carried.includes(SpellElement.thingOf(item)!))
    const index = items.findIndex((item, at) => {
      if (carried.includes(SpellElement.thingOf(item)!)) return false
      const box = boxes[at]!
      const edge = firstCarried >= 0 && at > firstCarried ? held[end] : held[start]
      return (box[start] + box[end]) / 2 > edge
    })
    if (index < 0) {
      const last = boxes.at(-1)
      return { before: undefined, at: (last ? last[end] + LINE_GAP_PX : host[start] + LINE_GAP_PX) - origin, isRow }
    }
    const previous = boxes[index - 1]
    const gap = previous ? (boxes[index]![start] - previous[end]) / 2 : LINE_GAP_PX
    return { before: SpellElement.thingOf(items[index]!), at: boxes[index]![start] - gap - origin, isRow }
  }

  /**
   * Where `element` lies, as the layout puts it:  its box less any `translate` it's gliding by (`Glides`).
   * - So a place doesn't jump about while items glide to theirs, which would move them again, and again.
   */
  private static layoutBox(element: Element): DOMRect {
    const box = element.getBoundingClientRect()
    const [dx = 0, dy = 0] = getComputedStyle(element)
      .translate.split(" ")
      .map((part) => Number.parseFloat(part) || 0)
    return new DOMRect(box.x - dx, box.y - dy, box.width, box.height)
  }

  /**
   * The elements a drag of ours carries, in a list people may reorder:  every selected item's, in the list's order,
   * when ours is selected;  else ours alone.
   */
  private carriedElements(): HTMLElement[] {
    const siblings = [...(this.domElement.parentElement?.children ?? [])] as HTMLElement[]
    const selected = this.isSelected ? siblings.filter((element) => SpellElement.componentOf(element)?.isSelected) : []
    return selected.length > 1
      ? [this.domElement, ...selected.filter((element) => element !== this.domElement)]
      : [this.domElement]
  }

  ////////////////
  // ## A template's handlers (epic `elemental-spell` P5)
  ////////////////

  /**
   * One of our element's mouse events, sent to our thing (epic `elemental-spell` P9):
   * `click` is `click`, `mousedown` is `mouse down` -- see `THING_EVENTS`.
   * - Through the program's core, `core.send()`:  our thing's handler takes it (`- on mouse down:` is
   *   `onMouseDown()`), or hands it up with `pass event` -- the list holding it, then the app.
   * - Sent once, by the INNERMOST thing's element:  an element around us doesn't send it again.
   *   - Except a view drawn as PART of another's drawing, with no handler of its own for it, e.g. a card's
   *     `<card-image>`:  the view whose drawing it's in sends it (`viewDrawing()`), so a click on a card's picture
   *     clicks the card (epic `language` I105).
   * - Not a press in a control inside us:  that's the control's.
   * - Spell never reads the browser's event:  the mouse and keys are `core.input` (`noteInput()`).
   * - A program running elsewhere (Python, `core.remote`) hears only its own handler, as before.
   */
  private runThingHandler(event: Event) {
    const spellEvent = THING_EVENTS[event.type]
    const thing = this.currentThing as Record<string, unknown> | undefined
    if (!spellEvent || !thing || HANDLED_EVENTS.has(event) || this.isInAControl(event)) return
    // part of another view's drawing, and not ours to take:  that view's
    if (viewDrawing(this.domElement) && !SpellElement.handles(thing, spellEvent)) return
    HANDLED_EVENTS.add(event)
    this.noteInput(event)
    const { core } = this.entry!
    if (event.type === "mouseenter") core.input?.pointAt(thing)
    this.runWhile(event, thing)
    // a click its thing would take, while it isn't clickable, `- clickable when it is face down`:  nothing happens
    const isClick = CLICK_HANDLERS.includes(SpellElement.handlerNameFor(spellEvent))
    const isAble = () => !isClick || !SpellElement.handles(thing, spellEvent) || !!core.isAble(thing, "clickable")
    if (!isAble()) return
    this.sendToThing(spellEvent, isAble)
  }

  /**
   * Send `spellEvent`, e.g. `click`, `drag-cancelled`, to our thing, through the program's core:
   * its handler takes it (`onDragCancelled()`), or hands it up its chain (`core.send()`).
   * - A press (`PRESSES`) goes through the queue, if anything takes it:  it runs when no action is running.
   *   - `canRun`:  may it still, when its turn comes?
   * - The mouse's other events run at once.
   * - A program running elsewhere (Python, `core.remote`) hears only its own handler.
   */
  private sendToThing(spellEvent: string, canRun?: () => boolean) {
    const thing = this.currentThing as Record<string, unknown> | undefined
    const core = this.entry?.core
    if (!thing || !core) return
    if (!core.remote && core.send) {
      if (PRESSES.has(spellEvent) && core.takesEvent(thing, spellEvent)) {
        return core.runPressed(thing, spellEvent, () => core.send(thing, spellEvent), canRun)
      }
      return this.runHandler(() => core.send(thing, spellEvent))
    }
    if (!SpellElement.handles(thing, spellEvent)) return
    this.runHandler(() => core.runHandler(thing, SpellElement.handlerNameFor(spellEvent), { type: spellEvent }))
  }

  /** The handler method for `spellEvent`:  `onDragCancelled` for `drag-cancelled`. */
  private static handlerNameFor(spellEvent: string): string {
    return `on${spellEvent.replace(/(^|-)(\w)/g, (_dash, _start, letter: string) => letter.toUpperCase())}`
  }

  /** Does `thing` have its own handler for `spellEvent`? */
  private static handles(thing: Record<string, unknown>, spellEvent: string): boolean {
    return typeof thing[SpellElement.handlerNameFor(spellEvent)] === "function"
  }

  /**
   * Our thing's `while` handler for this moment, if it has one (Q51, Q52 A).
   * - `- while the mouse is down:` starts as the mouse goes down on us, and is put back as it goes up anywhere.
   * - `- while the mouse is over it:` as it comes and goes.
   * - Through core's `startWhile()` / `endWhile()`, as a drag's `while` is.
   */
  private runWhile(event: Event, thing: Record<string, unknown>) {
    const { core } = this.entry!
    if (event.type === "mousedown" && typeof thing.whileMouseDown === "function") {
      this.runHandler(() => core.startWhile(thing, "whileMouseDown"))
      const end = () => this.runHandler(() => core.endWhile(thing, "whileMouseDown"))
      window.addEventListener("mouseup", end, { once: true, capture: true })
    } else if (event.type === "mouseenter" && typeof thing.whileMouseOver === "function") {
      this.runHandler(() => core.startWhile(thing, "whileMouseOver"))
    } else if (event.type === "mouseleave" && typeof thing.whileMouseOver === "function") {
      this.runHandler(() => core.endWhile(thing, "whileMouseOver"))
    }
  }

  /**
   * The program's core keeps up with the page (`core.listenToBrowser()`):  its mouse and keys (`core.input`), and its
   * live values (the window, the clock, the device;  epic `solid-2-final` P35).
   * - From the moment one of its elements is on the page (`whileOnPage()`), or hears an event;
   *   once per core, listening on the window, for as long as any of its elements is on the page.
   *   - Each element holds it while it's on the page (`releaseInput()`):  as the last one goes, it stops listening,
   *     so a page that's gone no longer hears keys (epic `solid-2-final` I80:  the editor's menu bar is a program,
   *     its ⌘S an action, and it saved after the page had gone).
   * - The meta key is command on a Mac, control elsewhere:  this page's system says.
   * - As the mouse is still down on a thing, it's sent `mouse still down`.
   * - Keys go to the thing that has the focus, else the app (Q35 B:  the focus chain for keys):
   *   - first to the first enabled action whose shortcut it is, up that chain, then up the chains of the things whose
   *     drawings hold it (`focusedThings()`, `ActionMenus.runShortcut()`)
   *   - else as `key down` with the key's name, `- on key down with a key:`
   */
  private noteInput(event?: Event) {
    const { core } = this.entry ?? {}
    if (!core?.input || !this.domElement.isConnected) return
    if (this.inputCore === core) return
    this.releaseInput()
    this.inputCore = core
    let listening = LISTENING_CORES.get(core)
    if (!listening) LISTENING_CORES.set(core, (listening = { elements: new Set(), stop: SpellElement.listenFor(core) }))
    listening.elements.add(this)
    if (event instanceof KeyboardEvent || event instanceof MouseEvent) core.input.set({ shiftKey: event.shiftKey })
  }

  /**
   * We're off the page:  our core no longer keeps up with it for us (`noteInput()`).
   * - The last of its elements gone, it stops listening, after a moment:  an element moved comes straight back.
   * - Until then, a key isn't the program's (`listenFor()`).
   */
  private releaseInput() {
    const core = this.inputCore
    this.inputCore = undefined
    const listening = core && LISTENING_CORES.get(core)
    if (!listening) return
    listening.elements.delete(this)
    if (listening.elements.size) return
    setTimeout(() => {
      if (listening.elements.size || LISTENING_CORES.get(core) !== listening) return
      LISTENING_CORES.delete(core)
      listening.stop()
    })
  }

  /** Start `core` keeping up with the page -- see `noteInput()`;  returns what stops it all. */
  private static listenFor(core: Core): () => void {
    // the window, the clock and the device too (epic `solid-2-final` P35):  a runtime from before has only the input
    const appRoot = () => (core as { appRoot?: Element }).appRoot
    const stopListening = core.listenToBrowser
      ? core.listenToBrowser(window, { isMac: IS_MAC, root: appRoot })
      : core.input.listen(window, { isMac: IS_MAC })
    core.input.onStillDown = (thing) => void core.send?.(thing, "mouse-still-down")?.catch(() => {})
    // `- when it comes on screen:`, sent as a thing's drawing scrolls into view, or out of it
    if (core.screen) core.screen.onScreenChange = (thing, type) => void core.send?.(thing, type)?.catch(() => {})
    // none of its elements on the page any more:  what the page hears isn't the program's
    const isOnPage = () => !!LISTENING_CORES.get(core)?.elements.size
    // `the focused thing`:  the thing whose element has the focus
    const focusIn = () => core.input.focusOn?.(SpellElement.focusedThing())
    const focusOut = () => queueMicrotask(() => core.input.focusOn?.(SpellElement.focusedThing()))
    const keyDown = (key: KeyboardEvent) => {
      if (!isOnPage()) return
      const focused = SpellElement.focusedThings()
      // an action's shortcut takes the key first (epic `elemental-spell` P10, Q35 B):  the focused thing's, then those
      // of the things whose drawings hold it
      if (ActionMenus.runShortcut(core, focused, key, IS_MAC)) return
      void core.send?.(focused[0], "key-down", { key: key.key.toLowerCase() })?.catch(() => {})
    }
    window.addEventListener("focusin", focusIn, { capture: true })
    window.addEventListener("focusout", focusOut)
    window.addEventListener("keydown", keyDown)
    return () => {
      stopListening()
      window.removeEventListener("focusin", focusIn, { capture: true })
      window.removeEventListener("focusout", focusOut)
      window.removeEventListener("keydown", keyDown)
    }
  }

  /** The thing whose element has the focus, through shadow roots:  where a key goes first (Q35 B). */
  private static focusedThing(): object | undefined {
    return SpellElement.focusedThings()[0]
  }

  /**
   * The thing whose element has the focus, then each thing whose drawing holds that element, innermost first,
   * through shadow roots:  where a shortcut key goes, in turn (`core.runShortcut()`).
   * - So a view's shortcuts work wherever the focus is in what it draws:  a record drawn in a dialog, a link in it.
   * - Nothing focused (`<body>`, after a click on text) while a modal dialog is open:  from the dialog, the topmost.
   *   The page behind it is `inert`, so a key can only be meant for the dialog.
   */
  private static focusedThings(): object[] {
    let active: Element | null = document.activeElement
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
    if (!active || active === document.body) active = SpellElement.openModal() ?? active
    const things: object[] = []
    for (let at: Element | null = active; at; at = at.parentElement ?? (at.getRootNode() as ShadowRoot).host ?? null) {
      const thing = SpellElement.componentOf(at)?.currentThing
      if (thing && !things.includes(thing)) things.push(thing)
    }
    return things
  }

  /** The topmost modal dialog open on the page (`UI.overlays`), if any;  none before Spell UI's runtime has loaded. */
  private static openModal(): Element | undefined {
    return "overlays" in UI ? UI.overlays.topmost("modal")?.element : undefined
  }

  @E.on("click")
  protected onThingClick(event: MouseEvent) {
    this.runThingHandler(event)
  }

  @E.on("dblclick")
  protected onThingDoubleClick(event: MouseEvent) {
    this.runThingHandler(event)
  }

  /**
   * A right click:  the menu its `context-menu=` names, if any (epic `elemental-spell` P10, Q30), and our handler.
   * - On a phone or tablet with no mouse, a finger held still sends it too, unless an `on long press` took it
   *   (`LongPress`, epic `language` P62, T154).
   */
  @E.on("contextmenu")
  protected onThingRightClick(event: MouseEvent) {
    const { entry } = this
    if (entry && !event.defaultPrevented) {
      ActionMenus.showContextMenu(event, this.domElement, this.currentThing, entry.core)
    }
    this.runThingHandler(event)
  }

  /**
   * A finger held still on us (`LongPress`, epic `language` T154):  `on long press`, our thing's or up its chain.
   * - Taken, it's no right click as well:  we say so to `LongPress` (`preventDefault()`).
   */
  @E.on(LONG_PRESS_EVENT)
  protected onThingLongPress(event: MouseEvent) {
    const thing = this.currentThing as Record<string, unknown> | undefined
    const core = this.entry?.core
    if (!thing || !core || this.isInAControl(event)) return
    const takes = core.remote ? SpellElement.handles(thing, LONG_PRESS) : core.takesEvent(thing, LONG_PRESS)
    if (takes) event.preventDefault()
    this.runThingHandler(event)
  }

  @E.on("auxclick")
  protected onThingCenterClick(event: MouseEvent) {
    if (event.button === 1) this.runThingHandler(event)
  }

  @E.on("mousedown")
  protected onThingMouseDown(event: MouseEvent) {
    this.runThingHandler(event)
  }

  @E.on("mouseup")
  protected onThingMouseUp(event: MouseEvent) {
    this.runThingHandler(event)
  }

  @E.on("mouseenter")
  protected onThingMouseEnter(event: MouseEvent) {
    this.runThingHandler(event)
  }

  @E.on("mouseleave")
  protected onThingMouseLeave(event: MouseEvent) {
    this.runThingHandler(event)
  }

  /** Did `event`'s press start in a control inside us, e.g. a field or a checkbox:  its press, not a drag of ours? */
  private isInAControl(event: Event): boolean {
    for (const target of event.composedPath()) {
      if (target === this.domElement) return false
      if (target instanceof Element && target.matches(CONTROL_SELECTOR)) return true
    }
    return false
  }

  /**
   * Is a finger on a view's element, any runtime copy's:  a long press there is `on long press`, else its right-click
   * menu (`LongPress`).
   * - Fingers only:  with a mouse, a press held on a card is still its own drag (Owen, 2026-11-23, editor I330).
   */
  private static isLongPressOnAView(path: readonly EventTarget[], pointerType: string): boolean {
    return pointerType === "touch" && path.some((target) => target instanceof Element && isViewTag(target.localName))
  }

  /** May people reorder `list`'s items, dragging them?  Its type says so:  `its items can be reordered`. */
  private static reorders(list: object | undefined): boolean {
    return (list?.constructor as { reorderItemsAfter?: number } | undefined)?.reorderItemsAfter !== undefined
  }

  /**
   * The program's right-click menu along `path` (innermost first), as a right click in Run finds it:
   * each view's element on the path, innermost first, looks from the path's start up to itself (`onThingRightClick()`).
   * - The editor's part menu, in Edit, shows these first, then a thick line, then its own (epic `editor` I76).
   * - None:  `undefined`.
   */
  static programMenuAt(path: readonly EventTarget[]): MenuItem[] | undefined {
    for (const target of path) {
      const component = target instanceof Element ? SpellElement.componentOf(target) : undefined
      const entry = component?.entry
      if (!component || !entry) continue
      const items = ActionMenus.contextMenuItemsOf(path, component.domElement, component.currentThing, entry.core)
      if (items) return items
    }
    return undefined
  }

  /** `programMenuAt()` for a right click on `element` itself:  the Views tree's row, the Menu key. */
  static programMenuOf(element: Element): MenuItem[] | undefined {
    // as an event's path:  each shadow root between what's in it and its host, where a drawing's menu may sit
    const path: (Element | ShadowRoot)[] = []
    for (let at: Element | undefined = element; at;) {
      path.push(at)
      const root = at.getRootNode()
      if (!at.parentElement && root instanceof ShadowRoot) path.push(root)
      at = at.parentElement ?? (root instanceof ShadowRoot ? root.host : undefined)
    }
    return SpellElement.programMenuAt(path)
  }

  /** The `SpellElement` behind `element`, if it's a view's element. */
  static componentOf(element: Element): SpellElement | undefined {
    const { component } = element as Partial<E.DOMElement>
    return component instanceof SpellElement ? component : undefined
  }

  ////////////////
  // ## Selecting (epic `outline-spell` P29)
  ////////////////

  /**
   * Is our thing selected in its list (`ViewableList.selection`)?  Styled by `:state(selected)`.
   * - Followed:  it changes as people click, here or on another of the list's items.
   */
  @E.cssState("selected")
  get isSelected(): boolean {
    const thing = this.currentThing
    const list = this.ownerList as { selection?: Iterable<unknown> } | undefined
    return !!thing && !!list?.selection && [...list.selection].includes(thing)
  }

  /**
   * A click on a thing whose type says `selectable`:  it selects it in its list.
   * - Plain:  only it.
   * - Command (ctrl):  it's added, or taken away if it was selected.
   * - Shift:  everything from the last one clicked to it, in the list's order.
   * - The program's own click handlers still run:  this only selects.
   */
  @E.on("click")
  protected onClickToSelect(event: MouseEvent) {
    const thing = this.currentThing
    const list = this.ownerList as SelectableList | undefined
    if (!thing || !list?.select || !this.entry?.core.isAble(thing, "selectable")) return
    let selection = LIST_SELECTIONS.get(list)
    if (!selection) LIST_SELECTIONS.set(list, (selection = new ListSelection()))
    const items = [...(list as unknown as Iterable<object>)]
    list.select(selection.clicked(thing, { items, selected: [...list.selection], keys: event }))
  }

  /** The list `element` draws, if it's a viewable list's element -- `undefined` if not. */
  static listOf(element: Element): object | undefined {
    const component = (element as Partial<E.DOMElement>).component
    const thing = component instanceof SpellElement ? component.currentThing : undefined
    return thing && "items" in thing ? thing : undefined
  }

  /** What a program calls a thing of `Class`, e.g. `card` for `Card`, `stockPile` for `StockPile`. */
  private static instanceName(Class: Function): string {
    return Class.name.charAt(0).toLowerCase() + Class.name.slice(1)
  }

  /**
   * Number our children, so CSS alone can lay out a viewable list's items:
   * each child's `--index` (from 0), and our `--count`.
   * - e.g. a pile's cards, each 10% lower than the one before:  `top: calc(var(--index) * 10%)`.
   * - Again whenever they change:  a card added, taken away, or moved within the list.
   * - Every child element, the page's too:  `<solitaire-tableau>` written by hand, with cards inside.
   * - A viewable LIST's element only:  a card numbering its own (no) children would hide its pile's `--count`.
   * - SIDE EFFECT:  writes the custom properties into each child's `style` and ours.
   */
  @E.watches({ childList: true })
  protected numberItems() {
    const thing = this.currentThing
    if (!thing || !("items" in thing)) return
    const children = [...this.domElement.children] as HTMLElement[]
    children.forEach((child, index) => child.style.setProperty("--index", String(index)))
    this.domElement.style.setProperty("--count", String(children.length))
    // our items, reordered here:  each glides from where it was (`moveHere()`)
    if (this.gliding) Glides.glideNoted(this.gliding)
    this.gliding = undefined
  }

  /**
   * Load each Spell UI family our drawing uses, the first time one of its tags shows in our shadow root:
   * a card drawn as `<ui-text>`, or as `<es-texto>` in a Spanish program.
   * - Why here:  a root (`<spell-viewer>`, `<ui-root>`) loads the tags in its own content and shadow root,
   *   never inside another element's shadow root, where our drawing is.
   * - A page language's tags load once the runner has turned the language on (`RootLoader.useLanguage()`).
   * - Watches until we're released:  a drawing that changes may draw a tag of another family.
   * - NEVER throws:  a family that won't load leaves its tags undrawn, and says so in the console.
   */
  private loadSpellUIFamilies() {
    const shadowRoot = this.domElement.renderRoot
    const loadNew = () => {
      for (const tag of RootLoader.undefinedTags(shadowRoot)) {
        RootLoader.loadTag(tag)?.catch((error: unknown) =>
          E.Warnings.warn(`<${this.domElement.localName}>`, `can't load the Spell UI family of <${tag}>`, error)
        )
      }
      this.fillActionMenus(shadowRoot)
    }
    loadNew()
    // our SHADOW root:  `@E.watches` watches the light DOM
    const observer = new MutationObserver(loadNew)
    observer.observe(shadowRoot, { childList: true, subtree: true })
    this.domElement.addReleaseCallback(() => observer.disconnect())
  }

  /**
   * Each toolbar or menu our drawing names a menu for, `<ui-toolbar menu="GameMenu" />`, gets its actions
   * (epic `elemental-spell` P10):  `ActionMenus.fill()`.
   * - An app's drawing is our children (`drawsInItsChildren`):  watched as they change (`@E.watches`).
   */
  private fillActionMenus(root: ParentNode) {
    const { entry } = this
    if (entry) ActionMenus.fill(root, this.currentThing, entry.core)
  }

  /** Our children changed:  an app's drawing may have drawn a toolbar naming a menu. */
  @E.watches({ childList: true, subtree: true })
  protected onChildrenDrawn() {
    const { entry } = this
    if (entry && drawsInItsChildren(entry.Class)) this.fillActionMenus(this.domElement)
  }

  /**
   * Handed a thing by the program:  our `id` is its name (J43),
   * so the browser's inspector says which thing we draw:  `<solitaire-card id="queen-of-spades">`.
   * - A second of the program's things with that name, e.g. from a second deck:  `queen-of-spades-2`.
   *   Which is which is the program's to say:  see `core.elementIdFor()`.
   * - It follows the thing's name:  a card whose rank changes changes its id.
   * - A thing with no name:  no id.
   * - An id the page gave the tag itself is kept.
   * - Never read back:  while we have a handed thing, our `id` is never looked up (`currentThing`).
   *   Spell UI doesn't hear `id` either:  it's none of our vocabulary's attributes.
   */
  private nameAfterHandedThing() {
    let written: string | undefined
    createEffect(
      () => {
        const thing = this.handedThing
        return thing && this.entry?.core.elementIdFor(thing)
      },
      (id) => {
        const element = this.domElement
        if (element.id && element.id !== written) return
        if (id) element.id = id
        else element.removeAttribute("id")
        written = id
      }
    )
  }

  ////////////////
  // ## The element and its thing agree (P13)
  ////////////////

  /**
   * Keep each of our type's properties the same on our thing and on our element, both ways (epic `drawable-thing` P13):
   * - the page changes the element (`setAttribute("rank", "2")`, `card.rank = 2`):  the thing's property follows, at once
   * - the thing changes (`card.turnOver()`):  the element's attribute follows, so the browser's inspector shows it
   * - a new thing:  its own values win, written onto the element --
   *   except a thing made for a tag the PAGE wrote (by hand, or in a layout):
   *   each attribute the page gave the tag is written to the thing first
   * - No loops:  a value the other side already has is never written to it,
   *   and Spell UI's elements never hear their own attribute writes as a page change.
   */
  private keepThingAndElementAgreeing() {
    // the page's changes, as they happen:  attribute or property, it's one store (`DOMElement.setValue()`)
    this.domElement.addPropertyChangedCallback((key, value) => {
      // our own write of the thing's value (`writeElement()`):  the thing has it already
      if (key === this.writingElement) return
      const property = this.agreeing.get(key)
      const thing = property && this.currentThing
      if (thing) this.writeThing(property, thing, value)
    })
    for (const property of this.typeProperties) this.keepAgreeing(property)
  }

  /**
   * Keep `property` the same on our thing and our element, both ways -- see `keepThingAndElementAgreeing()`.
   * - Once per property:  a property it already keeps is left alone.
   */
  private keepAgreeing(property: TypeProperty) {
    const key = E.camelCase(property.spec.name)
    if (this.agreeing.has(key)) return
    this.agreeing.set(key, property)
    // a new thing takes the attribute the page gave the tag, e.g. `<card-image direction=down />`'s:
    // an effect of its own, which hears only a new thing, so the value it writes can't run it again (epic `language` I103)
    createEffect(
      () => this.currentThing,
      (thing) => {
        if (thing && this.pageWrote(property)) this.writeThing(property, thing, this.elementValueOf(property))
      }
    )
    // the thing this property last agreed with:  a new one the page wrote an attribute for took it, above
    let agreedWith: object | undefined
    createEffect(
      // runs the program's getters:  a write one makes to what it read never runs it again
      guardedDrawing(() => {
        const thing = this.currentThing
        return [thing, thing && this.shownValueOf(property, thing)] as const
      }),
      // the value read above, tracked:  read again here, in the effect's callback, a value that waits would follow nothing
      // (Solid warns `STRICT_READ_UNTRACKED`)
      ([thing, shown]) => {
        if (!thing) return
        const isNew = thing !== agreedWith
        agreedWith = thing
        if (!(isNew && this.pageWrote(property))) this.writeElement(property, thing, shown)
      }
    )
  }

  /**
   * Our type gained `properties` as the program runs, e.g. `step` once an edit adds `- its "step" is a number`
   * (`addNewProperties()`):  keep each one agreeing too, as the ones we were drawn with.
   * - Our tag's definition has their attributes by now.
   */
  keepNewPropertiesAgreeing(properties: TypeProperty[]): void {
    if (!this.owner) return
    runWithOwner(this.owner, () => {
      for (const property of properties) this.keepAgreeing(property)
    })
  }

  /**
   * Be one of our tag's drawn elements, until we're released:
   * so we hear of a property our type gains as the program runs (`addNewProperties()`).
   */
  private joinOurTag() {
    const ourTag = SpellElement.tagOf(this.domElement.localName)
    if (!ourTag) return
    const us = new WeakRef<SpellElement>(this)
    ourTag.components.add(us)
    this.domElement.addReleaseCallback(() => ourTag.components.delete(us))
  }

  /** Each property we keep agreeing, by its element's key, e.g. `shortRank` -- see `keepAgreeing()`. */
  private readonly agreeing = new Map<string, TypeProperty>()

  /** What we were drawn under:  what keeps a property our type gains as the program runs (`keepNewPropertiesAgreeing()`). */
  private owner: Owner | null = null

  /**
   * Did the page give our tag property `property` itself, so a thing made for the tag takes it?
   * - Never when the program handed us our `thing`:  then the element only shows the thing's values.
   */
  private pageWrote(property: TypeProperty): boolean {
    if (this.handedThing) return false
    if (SpellElement.isPropertyOnly(property)) return this.elementValueOf(property) != null
    return this.domElement.hasAttribute(property.spec.name)
  }

  /**
   * Write the element's `value` of `property` to `thing`, as `thing` takes it -- nothing when they agree already.
   * - A property its type always gives the same value can't be set, e.g. a tableau's `layout`
   *   (`- its layout is vertical`, a getter):  the element shows the thing's value again.
   */
  private writeThing(property: TypeProperty, thing: object, value: unknown) {
    if (this.agree(property, value, this.shownValueOf(property, thing))) return
    if (property.reference) return this.writeReference(property, thing, value)
    if (SpellElement.isReadOnly(thing, property.name)) return this.writeElement(property, thing)
    ;(thing as Record<string, unknown>)[property.name] = SpellElement.valueFor(property, value)
  }

  /** Is `thing`'s property `name` a getter with no setter, e.g. one its type always gives the same value? */
  private static isReadOnly(thing: object, name: string): boolean {
    for (let at: object | null = thing; at; at = Object.getPrototypeOf(at)) {
      const descriptor = Object.getOwnPropertyDescriptor(at, name)
      if (descriptor) return !!descriptor.get && !descriptor.set
    }
    return false
  }

  /**
   * Write the thing reference `text`, e.g. `"Tableau#T1"`, to `thing`'s property `property` (P18):
   * - a property holding a thing:  set to the thing the reference finds;  no attribute is nothing
   * - the list holding it, e.g. a card's `pile`:  moved to the list the reference finds,
   *   as a move in spell is, so the lists' rules are asked (`core.move()`)
   *   - a move they refuse, or no attribute:  it stays where it is, and the attribute shows that list again
   * - A reference that finds nothing (yet) changes nothing, and the attribute stays as written.
   */
  private writeReference(property: TypeProperty, thing: object, text: unknown) {
    const { entry } = this
    if (!entry) return
    const reference = typeof text === "string" ? text.trim() : ""
    const target = reference ? entry.core.thingForReference(reference) : undefined
    if (reference && !target) return
    if (property.reference === "thing") {
      ;(thing as Record<string, unknown>)[property.name] = target
      return
    }
    if (target) entry.core.move(thing, target)
    this.writeElement(property, thing)
  }

  /**
   * `thing`'s value of `property`, as its element shows it:
   * its own value, or for a property holding a thing, the thing's reference, e.g. `"Tableau#T1"` (P18).
   * - Reads the thing's property:  a reader follows it.
   * - Unset, reading only its implied default (its first choice, else `""`, `0`, `false`):  nothing, so no attribute.
   *   - Except a getter with no setter (`isReadOnly()`):  the program's own value shows, whatever it equals.
   */
  private shownValueOf(property: TypeProperty, thing: object): unknown {
    // only shown:  a field a place's read left out isn't needed because the inspector would show it (epic `data` P12)
    const value = whileOnlyShowing(() => (thing as Record<string, unknown>)[property.name])
    // unset, it reads as its type's default, but shows no attribute, as HTML's don't (epic `prefs-and-undo` P7);
    // a getter its type always gives (`- its layout is stacked`) is the program's own value, whatever it equals
    if (!SpellElement.isReadOnly(thing, property.name) && readsAsImpliedDefault(thing, property.name, value))
      return undefined
    return property.reference ? this.entry?.core.referenceFor(value) : value
  }

  /**
   * Write `thing`'s value of `property` to the element's property, so its attribute shows it.
   * - Nothing when they agree already.
   * - A property holding a list has no attribute, nor does a `title` (`isPropertyOnly()`):
   *   its element property reads the thing's (`readThroughThing()`).
   * - Through the element's own property, which Spell UI writes back to the attribute:
   *   `rank="2"`, `face-up` when yes and gone when no, no attribute for nothing,
   *   `pile="Tableau#T1"` for a thing (P18).
   * - `shown`:  the value as a tracked read just gave it (`keepAgreeing()`), so it isn't read again;
   *   left out, it's read now.
   */
  private writeElement(property: TypeProperty, thing: object, ...shown: [unknown?]) {
    if (SpellElement.isPropertyOnly(property)) return
    const value = shown.length ? shown[0] : this.shownValueOf(property, thing)
    if (this.agree(property, this.elementValueOf(property), value)) return
    const outer = this.writingElement
    this.writingElement = E.camelCase(property.spec.name)
    try {
      ;(this.domElement as unknown as Record<string, unknown>)[property.property] = value
    } finally {
      this.writingElement = outer
    }
  }

  /**
   * The element key `writeElement()` is writing the thing's value to right now, e.g. `shortRank`:
   * the element hears it as any change (`keepThingAndElementAgreeing()`), but it came from the thing, so it isn't
   * written back -- which would read the thing's value again, untracked, inside the effect that wrote it.
   */
  private writingElement: string | undefined

  /**
   * Is `property` the element's property only, never written back to its attribute:
   * a list (`json`), or a `title` (`viewAttributeFor()`'s `propertyOnly`)?
   * - Its element value is only ever the page's:  the thing's is read through it (`readThroughThing()`).
   */
  private static isPropertyOnly(property: TypeProperty): boolean {
    return property.spec.kind === "json" || property.spec.reflect === false
  }

  /** The element's own value of `property`, as its attribute converted it, e.g. `"2"` for `rank="2"`. */
  private elementValueOf(property: TypeProperty): unknown {
    return this.domElement.attributeValues[E.camelCase(property.spec.name)]
  }

  /** Do the element's `elementValue` and the thing's `thingValue` of `property` say the same, e.g. `"2"` and `2`? */
  private agree(property: TypeProperty, elementValue: unknown, thingValue: unknown): boolean {
    if (property.spec.kind === "json") return Object.is(elementValue, thingValue)
    const definition = this.tagDefinition
    const attribute = definition.attribute(property.spec.name)
    return Object.is(definition.convert(attribute, thingValue), elementValue)
  }

  /**
   * Our tag's definition as it is NOW, with each attribute an edit has added since (`addNewProperties()`).
   * - NOT our own `elementDefinition`:  that's the one we were made with,
   *   which throws for a property our type gained later.
   */
  private get tagDefinition(): E.ElementDefinition {
    return (this.domElement.constructor as E.DOMElementClass).tagSetup.elementDefinition
  }

  /** `value`, as an attribute gave it, as property `property` takes it:  `"2"` => `2`, when 2 is a legal value. */
  static valueFor(property: TypeProperty, value: unknown): unknown {
    if (typeof value !== "string" || !property.values) return value
    const number = Number(value)
    return !property.values.includes(value) && property.values.includes(number) ? number : value
  }

  /**
   * Make reading each of `properties` on `TagClass`'s elements give the thing's own value, never a stale one:
   * `card.rank` is the number `2`, read right after `card.turnOver()` or `card.setAttribute("rank", "2")`.
   * - With no thing yet, the element's own value, as Spell UI keeps it.
   * - Writing one is Spell UI's own setter:  it converts, stores and writes the attribute back,
   *   and the thing hears of it (`keepThingAndElementAgreeing()`).
   * - A property holding a thing (P18):
   *   - reads as its reference:  `card.pile` is `"Tableau#T1"`
   *   - takes a reference or the thing itself:  `card.pile = tableau` is `card.pile = "Tableau#T1"`
   */
  static readThroughThing(TagClass: CustomElementConstructor, properties: TypeProperty[]): void {
    const { prototype } = TagClass as unknown as { prototype: object }
    for (const property of properties) {
      const own = Object.getOwnPropertyDescriptor(prototype, property.property)
      if (!own?.get || !own.set) continue
      const { get: elementValue, set: setElementValue } = own
      Object.defineProperty(prototype, property.property, {
        ...own,
        get(this: { component?: SpellElement }) {
          const { component } = this
          const thing = component?.currentThing
          return thing ? component!.shownValueOf(property, thing) : elementValue.call(this)
        },
        set(this: HTMLElement & { component?: SpellElement }, value: unknown) {
          const core = property.reference && entryOf(this.localName)?.core
          const isThing = core && value && typeof value === "object"
          setElementValue.call(this, isThing ? core.referenceFor(value) : value)
        }
      })
    }
  }

  /**
   * Make `tag` the element of view class `Class`, from `core`'s program, e.g. `solitaire-card` for `Card`.
   * - The first time:  a component class for the tag, defined on the page, built on:
   *   - the element class compiled TypeScript handed for `Class`, e.g. `CardElement` (`core.useElement()`, P10)
   *   - else a bare `SpellElement`, as for compiled javascript
   * - Its vocabulary is ours under that tag, plus an attribute per property its type declares (`typePropertiesOf()`):
   *   - an attribute the handed class names is its own, as written
   *   - one it doesn't, e.g. a super-type's property or the list holding it, is added as for javascript
   *   - so both targets' tags have the same attributes, and behave the same
   * - Its methods are its type's (`addMethods()`).
   * - Its sheet is its type's (`sheetFor()`).
   * - A class built on a Spell UI element (`core.uiElementOf()`, `a ui tree view`) is that element's instead:
   *   `UIViewElements`.
   * - Again (a program run again after an edit, or another `<spell-viewer>` running the same project):
   *   the platform can't define a tag twice, so it stays, and what's behind it is swapped (epic `drawable-thing` P7):
   *   - it draws with the latest `core` from then on (`SPELL_ELEMENTS`)
   *   - its type's CSS is replaced in every element of the tag on the page, at once (`restyle()`)
   *   - what it draws comes from its `thing`, so a program run again draws its new things with their new `draw()`
   */
  static defineFor(tag: string, Class: Function, core: Core): void {
    // built on a Spell UI element, `a "netlist column" is a ui tree view`:  that element's, not ours
    const uiElement = core.uiElementOf(Class)
    if (uiElement) return UIViewElements.defineFor(tag, Class, core, uiElement)
    SPELL_ELEMENTS.set(tag, heldByRunOf(core, `tag:${tag}`, { Class, core }))
    // on a phone, a finger held on a view opens its right-click menu (epic `language` P62)
    LongPress.listen(SpellElement.isLongPressOnAView)
    const Base = (core.elementClassOf(Class) ?? SpellElement) as typeof SpellElement
    // never "":  `UI.styles.register()` takes that as "unregister", and the tag's elements would lose the sheet
    const css = SpellElement.sheetFor(tag, Class, Base) || `/* <${tag}>:  no styles of its own */`
    const api = core.elementApiOf(Class)
    const written = SpellElement.writtenAttributesOf(Base)
    const properties = SpellElement.typePropertiesOf(api, written)
    if (customElements.get(tag)) {
      SpellElement.addNewProperties({ tag, Class, css, properties, api })
      return SpellElement.restyle(tag, css)
    }
    const Component = SpellElement.componentFor({ tag, Class, Base, css, properties, written })
    const TagClass = Component.define()
    // the page's runtime has installed its settings by now (a program runs on it), so the tag is defined at once
    if (!TagClass) throw new Error(`SpellElement:  <${tag}> isn't defined:  no runtime for its elements yet`)
    TAGS.set(tag, { properties, written, Component, components: new Set() })
    SpellElement.readThroughThing(TagClass, properties)
    SpellElement.addMethods(TagClass, api.methods, Base)
  }

  /**
   * The component class of `tag`, for view class `Class` on element class `Base`:
   * our vocabulary under its tag, plus an attribute per one of its type's `properties`, and its sheet.
   * - `written`:  the attributes `Base` names itself;  one that's none of the type's properties is a plain attribute.
   * - Its `typeProperties` IS `properties`:  a property its type gains later is added to it (`addNewProperties()`).
   */
  private static componentFor(setup: ComponentSetup): ViewComponentClass {
    const { tag, Class, Base, css, properties, written } = setup
    const derived = new Set(properties.map((property) => property.spec.name))
    // our names under its tag, then its type's:  typed as ours, whose tag is a literal
    const vocabulary = {
      ...spellElementVocabulary,
      tag,
      noun: Object.hasOwn(Base, "vocabulary") ? Base.vocabulary.noun : Class.name,
      attributes: [
        ...spellElementVocabulary.attributes,
        ...properties.map((property) => property.spec),
        // one the handed class adds that's none of its type's properties:  a plain attribute
        ...written.filter((attribute) => !derived.has(attribute.name))
      ]
    } as unknown as typeof spellElementVocabulary
    return class extends Base {
      @E.proto static vocabulary = vocabulary
      @E.proto static typeProperties = properties
      // the sheet is named for the tag, so `restyle()` can replace it
      @E.protoMerged static elementSetup: Partial<E.ElementSetup> = {
        styleSheets: { ...Base.prototype.elementSetup.styleSheets, [tag]: css }
      }
    }
  }

  /**
   * `tag`, defined already, takes each of `properties` it doesn't have yet (epic `editor`, Live Edit Everywhere, I47):
   * an edit added `- its "step" is a number`, and the program took it as it runs.
   * - The platform fixed the tag's attributes when it defined it, so the tag's definition GROWS in place
   *   (`E.DOMElement.addAttributes()`):
   *   - each element of the tag gets the new property and attribute, `counter.step` and `step="2"`
   *   - and hears the page write that attribute, through a watcher on the element
   * - Each element on the page keeps the new properties agreeing with its thing, both ways, as it does the others
   *   (`keepNewPropertiesAgreeing()`):  the same element, the same thing, nothing drawn again.
   * - A method the type gained becomes the element's too (`addMethods()`).
   * - A property the type lost, or whose kind of attribute changed, stays on the element until Restart:
   *   the edit that does that isn't taken as the program runs (`LiveEdit`).
   */
  private static addNewProperties(edited: EditedType): void {
    const { tag, Class, css, properties, api } = edited
    const known = TAGS.get(tag)
    const TagClass = customElements.get(tag) as E.DOMElementClass | undefined
    if (!known || !TagClass?.tagSetup) return
    const names = new Set(known.properties.map((property) => property.spec.name))
    const added = properties.filter((property) => !names.has(property.spec.name))
    const Base = Object.getPrototypeOf(known.Component) as typeof SpellElement
    SpellElement.addMethods(TagClass, api.methods, Base)
    if (!added.length) return
    const all = [...known.properties, ...added]
    const Next = SpellElement.componentFor({ tag, Class, Base, css, properties: all, written: known.written })
    // `register()` refuses a second vocabulary for a tag:  swap the new one in first
    E.SpellSolid.settings.words.registerVocabulary(Next.prototype.vocabulary, "replace")
    const definition = new E.ElementDefinition(Next.prototype.vocabulary)
    E.UIComponent.register.call(Next, definition)
    const components = SpellElement.liveComponentsOf(known)
    try {
      E.DOMElement.addAttributes(
        TagClass,
        E.UIComponent.tagSetupFor(Next, definition),
        components.map((component) => component.domElement)
      )
    } catch (error) {
      // e.g. a property named like one of the element's own members:  its value works, its attribute waits for Restart
      console.warn(`<${tag}>:  a new property shows as an attribute after Restart:`, error)
      return
    }
    // ONE list:  every component of the tag, old or new, reads the properties it has now
    known.properties.push(...added)
    Next.prototype.typeProperties = known.properties
    known.Component = Next
    // its properties were all put on again:  each reads through to the thing again, the new ones too
    SpellElement.readThroughThing(TagClass, known.properties)
    for (const component of components) component.keepNewPropertiesAgreeing(added)
  }

  /** The components of a tag's elements still in memory, drawn since it was defined. */
  private static liveComponentsOf(known: SpellElementTag): SpellElement[] {
    const found: SpellElement[] = []
    for (const ref of known.components) {
      const component = ref.deref()
      if (component) found.push(component)
      else known.components.delete(ref)
    }
    return found
  }

  /** What `tag` was defined with, page-wide -- `undefined` before it's defined. */
  static tagOf(tag: string): SpellElementTag | undefined {
    return TAGS.get(tag)
  }

  /**
   * The vocabulary of a view template's element class, as compiled TypeScript writes it (P10):
   * ours under its `tag`, called by its `noun`, with `attributes` after ours.
   *
   * ```ts
   * @E.proto static vocabulary = SpellElement.vocabularyFor("solitaire-card", "card", [
   *   { name: "rank", kind: "string", description: "Its rank." }
   * ])
   * ```
   * - The page defines the tag with it, adding each attribute it leaves out:  see `defineFor()`.
   * - Typed as ours, whose tag is a literal.
   */
  static vocabularyFor(tag: string, noun: string, attributes: E.AttributeSpec[]): typeof spellElementVocabulary {
    const vocabulary = {
      ...spellElementVocabulary,
      tag,
      noun,
      attributes: [...spellElementVocabulary.attributes, ...attributes]
    }
    return vocabulary as unknown as typeof spellElementVocabulary
  }

  /**
   * The attributes element class `Base`'s own vocabulary adds to ours, e.g. `rank` for `CardElement`:
   * none for ours, or for a class that names none.
   */
  static writtenAttributesOf(Base: typeof SpellElement): E.AttributeSpec[] {
    if (Base === SpellElement || !Object.hasOwn(Base, "vocabulary")) return []
    const ours = new Set<string>(spellElementVocabulary.attributes.map((attribute) => attribute.name))
    return (Base.vocabulary.attributes as readonly E.AttributeSpec[]).filter((attribute) => !ours.has(attribute.name))
  }

  /**
   * The sheet of `tag`, view class `Class`'s element built on element class `Base`:
   * - `Base`'s own sheet under `tag`, if it has one, after its super-types' (`cssOf()`):
   *   compiled TypeScript's `styleSheets: { "solitaire-card": Card.css }`
   * - else `Class`'s, its super-types' first (`cssOf()`), as for javascript
   * - `""` if neither has any.
   */
  static sheetFor(tag: string, Class: Function, Base: typeof SpellElement): string {
    const written = Base.prototype.elementSetup.styleSheets?.[tag]
    if (written === undefined) return SpellElement.cssOf(Class)
    return [SpellElement.cssOf(Object.getPrototypeOf(Class)), written].filter(Boolean).join("\n")
  }

  /**
   * The attributes of a type's properties, from its `api`, e.g. `short-rank` for `short_rank`:
   * see `viewAttributeFor()` in `spell/util`.
   * - Text, a number or a choice:  an attribute and a property.
   * - A thing, e.g. a pile:  an attribute holding its reference, `pile="Tableau#T1"` (P18).
   *   So is the list holding it, for `a card belongs to one pile`.
   * - Anything else, e.g. a list:  a property only.
   * - A name the page or Spell UI already means something by (`id`, `hidden`, `disabled` ...) is left out.
   * - A `title` is the view's own:  its element's `title` property, never written back as the tooltip attribute
   *   (`propertyOnly`, `isPropertyOnly()`).
   * - `written`:  attributes an element class names itself (`writtenAttributesOf()`), each used as written.
   */
  static typePropertiesOf(api: ElementApi, written: E.AttributeSpec[] = []): TypeProperty[] {
    const properties: TypeProperty[] = []
    for (const { name, type, values, owner } of api.properties) {
      const attribute = viewAttributeFor(name, type, owner)
      if (!attribute) continue
      const { kind, description, reference, propertyOnly } = attribute
      properties.push({
        name,
        property: attribute.property,
        values,
        ...(reference ? { reference } : {}),
        // its type's `one of` values too:  a property editor offers them, e.g. a priority's low, normal or high
        spec: written.find((spec) => spec.name === attribute.name) ?? {
          name: attribute.name,
          kind,
          description,
          ...(values?.length ? { values: values.map(String) } : {}),
          // a `title`:  the view's own, never the browser's tooltip
          ...(propertyOnly ? { property: attribute.property, reflect: false } : {})
        }
      })
    }
    return properties
  }

  /**
   * Give `TagClass`'s elements a method for each of `methods`, calling its thing's:  `turnOver()` => `turn_over()`.
   * - One element class `Base` has itself, e.g. compiled TypeScript's `CardElement.turnOver()`, is called instead:
   *   so a method written there runs, for a page's `card.turnOver()`.
   * - A name the element already has (`remove`, `click` ...) is left out.
   */
  static addMethods(TagClass: CustomElementConstructor, methods: string[], Base = SpellElement): void {
    const { prototype } = TagClass as unknown as { prototype: Record<string, unknown> }
    for (const method of methods) {
      const name = E.camelCase(method.replace(/_/g, "-"))
      if (name in prototype) continue
      const isWritten = SpellElement.hasOwnMethod(Base, name)
      Object.defineProperty(prototype, name, {
        configurable: true,
        value(this: { component?: SpellElement }, ...args: unknown[]) {
          const { component } = this
          if (isWritten)
            return (component as unknown as Record<string, (...args: unknown[]) => unknown>)?.[name]?.(...args)
          const thing = component?.currentThing as Record<string, (...args: unknown[]) => unknown> | undefined
          return thing?.[method]?.(...args)
        }
      })
    }
  }

  /** Does element class `Base`, or a class between it and us, have a method `name` of its own? */
  private static hasOwnMethod(Base: typeof SpellElement, name: string): boolean {
    for (let at = Base.prototype; at && at !== SpellElement.prototype; at = Object.getPrototypeOf(at)) {
      if (typeof Object.getOwnPropertyDescriptor(at, name)?.value === "function") return true
    }
    return false
  }

  /** The view class `element`'s tag is for, e.g. `Card` for `<solitaire-card>` -- `undefined` for any other tag. */
  static classOf(element: Element): Function | undefined {
    return entryOf(element.localName)?.Class
  }

  /**
   * Was view tag `element` handed its thing by the program, e.g. by `draw the card`, rather than written by hand?
   * - Its `id` then is its thing's name, not a name the page gave it (`nameAfterHandedThing()`).
   */
  static isHandedAThing(element: Element): boolean {
    const { thing } = element as Element & { thing?: unknown }
    return !!thing && typeof thing === "object"
  }

  /** The thing view tag `element` draws, if any -- see `currentThing`. */
  static thingOf(element: Element): object | undefined {
    return (element as Element & { component?: SpellElement }).component?.currentThing
  }

  /**
   * Does `element` draw a thing its tag made for itself (`makeOwnThing()`), not one the program has:
   * a card's `<card-image card={it} />`, a pile's placeholder?
   */
  static drawsItsOwnThing(element: Element): boolean {
    const component = (element as Element & { component?: SpellElement }).component
    return !!component?.ownThing && component.currentThing === component.ownThing
  }

  /**
   * The events the thing `element` draws handles itself, by spell's names, for the Inspector's Events
   * (epic `debut` P27):  `click` for `- on click:`, `drag-cancelled` for `- on drag cancelled:`,
   * `card-dropped` for a pile's `- on card dropped:`.
   * - Its type's own handlers and its super-types', never the core's.
   * - None for an element that draws no thing.
   */
  static thingEventsOf(element: Element): string[] {
    const thing = SpellElement.thingOf(element)
    const events = new Set<string>()
    for (let proto = thing && Object.getPrototypeOf(thing); proto && !CORE_BASE_NAMES.has(proto.constructor.name);) {
      for (const [name, member] of Object.entries(Object.getOwnPropertyDescriptors(proto))) {
        if (typeof member.value !== "function") continue
        const event = HANDLER_EVENT.exec(name)
        if (event) events.add(kebabCase(event[1]!))
        const drag = DRAG_HANDLER_EVENT.exec(name)
        if (drag) events.add(kebabCase(`${drag[1]}${DRAG_EVENT_ENDINGS[drag[2]!]}`))
      }
      proto = Object.getPrototypeOf(proto)
    }
    return [...events]
  }

  /** `element`, or its nearest ancestor, that's a view template's tag -- `undefined` if none is. */
  static closestView(element: Element): Element | undefined {
    for (let at: Element | null = element; at; at = at.parentElement) {
      if (isViewTag(at.localName)) return at
    }
    return undefined
  }

  /**
   * Replace `tag`'s own sheet with `css`, in every shadow root that adopted it:  no element is drawn again.
   * - Spell UI's own way to swap a sheet (`UI.styles.register()`), as its hot reload does.
   * - Waits for the runtime, if it hasn't loaded yet.
   */
  static restyle(tag: string, css: string): void {
    const register = () => void UI.styles.register(tag, css)
    if ((globalThis as E.RuntimeGlobal)[E.RUNTIME_KEY]) register()
    else void UI.load().then(register)
  }

  /**
   * The CSS of view class `Class`:  each class's own `static css` (its type's `<css>`), its super-types' first.
   * - `""` if none has any.
   */
  static cssOf(Class: Function): string {
    const sheets: string[] = []
    for (let at: unknown = Class; typeof at === "function"; at = Object.getPrototypeOf(at)) {
      if (Object.hasOwn(at, "css")) sheets.unshift(String((at as unknown as { css: unknown }).css))
    }
    return sheets.join("\n")
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface SpellElement<Thing extends object = object> extends E.AttributeValues<typeof spellElementVocabulary> {}

/**
 * Let `core` define its view classes' elements:  sets `core.elementDefiner`.
 * - And `core.beforeMove`:  a thing that moves glides to where it lands (`Glides`).
 * - And `core.giveDefaults`:  the element an app is drawn in gives what's inside it the program's widget defaults
 *   (`<ui-defaults>`, epic `language` P29), as a `<ui-root defaults>` does (`E.RootSettings`);  none, it gives none.
 * - Called once per runtime copy, by `spellRuntime.ts`.
 */
export function installSpellElements(core: Core): void {
  core.elementDefiner = (tag, Class) => SpellElement.defineFor(tag, Class, core)
  core.beforeMove = (things) => Glides.noteWhereThingsAre(things)
  core.giveDefaults = (element, defaults) => {
    if (defaults) E.RootSettings.set(element, { defaults })
    else E.RootSettings.delete(element)
  }
}

/** One of a type's properties, as its element shows it -- see `SpellElement.typePropertiesOf()`. */
type TypeProperty = {
  /** Its name, as compiled, e.g. `short_rank`. */
  name: string
  /** Its element's property, e.g. `shortRank`. */
  property: string
  /** Its legal values, if it has some. */
  values?: unknown[]
  /**
   * Does it hold a thing, shown as the thing's reference (P18)?
   * - `thing`:  a property declared as a thing, e.g. `a card has a home as a pile`
   * - `owner`:  the list holding it, e.g. a card's `pile`, for `a card belongs to one pile`:  set by a move
   */
  reference?: "thing" | "owner"
  /** Its attribute, as a vocabulary declares it. */
  spec: E.AttributeSpec
}

/** What a view template's tag draws with:  its class, and the runtime of the program that defined it last. */
type SpellElementEntry = {
  /** The view class, e.g. `Card`. */
  Class: Function
  /** The runtime its program runs on:  draws its things. */
  core: Core
}

/** A view template's component class, e.g. `<solitaire-card>`'s:  ours, or compiled TypeScript's on ours. */
type ViewComponentClass = typeof SpellElement<object>

/** What makes a view template's component class -- see `SpellElement.componentFor()`. */
type ComponentSetup = {
  /** Its tag, e.g. `solitaire-card`. */
  tag: string
  /** The view class, e.g. `Card`. */
  Class: Function
  /** The element class it's built on:  compiled TypeScript's `CardElement`, else `SpellElement`. */
  Base: typeof SpellElement
  /** Its sheet. */
  css: string
  /** Each of its type's properties, as an attribute. */
  properties: TypeProperty[]
  /** The attributes `Base` names itself (`writtenAttributesOf()`). */
  written: E.AttributeSpec[]
}

/** A view type edited as its program runs, its tag defined already -- see `SpellElement.addNewProperties()`. */
type EditedType = Pick<ComponentSetup, "tag" | "Class" | "css" | "properties"> & {
  /** What its element shows of it:  its properties and methods. */
  api: ElementApi
}

/** What a view template's tag was defined with, page-wide -- see `TAGS`. */
type SpellElementTag = {
  /** Each of its type's properties it has an attribute for:  ONE list, which grows as an edit adds one. */
  properties: TypeProperty[]
  /** The attributes its element class names itself. */
  written: E.AttributeSpec[]
  /** Its component class now:  what an element made from now on draws with. */
  Component: ViewComponentClass
  /** The components of its elements drawn so far, held weakly:  each takes a property its type gains. */
  components: Set<WeakRef<SpellElement>>
}

/**
 * Each view template's tag, and what it draws with -- ONE map per page, on `globalThis`:
 * every runtime copy (each `<spell-viewer>` has its own) shares the page's custom elements.
 */
const SPELL_ELEMENTS: Map<string, KeptEntry> = ((globalThis as PageWide<Map<string, KeptEntry>>)[
  Symbol.for("spell-app:spell-elements")
] ??= new Map())

/**
 * A view tag's entry as `SPELL_ELEMENTS` keeps it:  held only as long as a run of its program keeps it
 * (`heldByRunOf()`, epic `solid-2-final` I24).
 * - Read it with `entryOf()` / `isViewTag()`, never the map itself.
 */
type KeptEntry = SpellElementEntry | WeakRef<SpellElementEntry>

/**
 * What view tag `tag` draws with, while its program's run still holds it -- else `undefined`.
 * - The same object each time, while it's held:  a component compares the entry it drew with by identity.
 */
function entryOf(tag: string): SpellElementEntry | undefined {
  const kept = SPELL_ELEMENTS.get(tag)
  return kept instanceof WeakRef ? kept.deref() : kept
}

/** Is `tag` a view template's, of a program a run still holds?  See `entryOf()`. */
function isViewTag(tag: string): boolean {
  return !!entryOf(tag)
}

/**
 * Keep `value` for as long as the program running on `core` does, under `key`:  how a page-wide map should hold it.
 * - A program running:  a `WeakRef`, its run holding `value` (`SpellRuntime.held`), so a program the editor left,
 *   and nothing else uses, is freed though the page's custom elements stay defined (epic `solid-2-final` I24).
 * - None:  `value` itself.
 * - The core's own `heldByRun()`, for `core`, a runtime copy's:  this file imports no core, only its types.
 */
function heldByRunOf<T extends object>(core: Core, key: string, value: T): T | WeakRef<T> {
  const held = (core as { RUNTIME?: { held?: Map<string, object> } }).RUNTIME?.held
  if (!held) return value
  held.set(key, value)
  return new WeakRef(value)
}

/**
 * What each view template's tag was defined with -- ONE map per page, on `globalThis`, as `SPELL_ELEMENTS`:
 * the runtime copy that defined a tag may not be the one that edits its type.
 */
const TAGS: Map<string, SpellElementTag> = ((globalThis as PageWide<Map<string, SpellElementTag>>)[
  Symbol.for("spell-app:spell-element-tags")
] ??= new Map())

/** `globalThis`, holding what's ONE per page under a symbol of its own:  `SPELL_ELEMENTS`, `TAGS`. */
type PageWide<T> = typeof globalThis & { [key: symbol]: T | undefined }

// a drop lands on the element of a viewable list its type says is droppable, or reordered,
// and it takes it if its rules say so (`can take a card if: ...`):  `Dragging` knows only what we tell it.
// - A rule of this copy's own:  the editor's layout runs on another copy, whose rule doesn't know our elements
Dragging.addDropRule({
  isDropTarget: (element) => {
    const list = SpellElement.listOf(element)
    const Class = list?.constructor as { reorderItemsAfter?: number } | undefined
    return !!Class && (!!SpellElement.componentOf(element)?.isDroppable || Class.reorderItemsAfter !== undefined)
  },
  takesDrop: (element) => {
    const component = SpellElement.componentOf(element)
    return !!component && component.takesDrag()
  }
})

/** Is this page's system a Mac:  its meta key is Command, and a Control-click is a right click. */
const IS_MAC = typeof navigator !== "undefined" && /mac/i.test(navigator.platform || navigator.userAgent)

/** What a press in starts no drag:  it's the control's, e.g. typing in a task's title. */
const CONTROL_SELECTOR = "input, textarea, select, button, [contenteditable]:not([contenteditable=false])"

/** How far the line sits past a list's first or last item, in pixels, when there's no gap to center it in. */
const LINE_GAP_PX = 2

/** A viewable list, as selecting reads it:  `ViewableList.selection`, `select()`. */
type SelectableList = { selection: Iterable<object>; select?: (items: Iterable<object>) => void }

/** Each list's clicks to select:  its last item clicked, where a shift-click's range starts. */
const LIST_SELECTIONS = new WeakMap<object, ListSelection<object>>()

/** Spell's name for a finger held still on a view, `on long press` (`LongPress`, epic `language` T154). */
const LONG_PRESS = "long-press"

/**
 * The browser's mouse events a view's thing may handle, by spell's name for each (Q30, Q32):
 * `mousedown` is `mouse down`, so `- on mouse down:` is its handler, `onMouseDown()`.
 * - Spell's names for events are the same whatever the language a template is written in (Owen's event-names page);
 *   a Spanish outline's `- al presionar el ratón:` waits for its words to map to them (C16).
 */
const THING_EVENTS: Record<string, string> = {
  click: "click",
  dblclick: "double-click",
  contextmenu: "right-click",
  [LONG_PRESS_EVENT]: LONG_PRESS,
  auxclick: "center-click",
  mousedown: "mouse-down",
  mouseup: "mouse-up",
  mouseenter: "mouse-enter",
  mouseleave: "mouse-leave"
}

/** A thing's own handler's name, and its event:  `onDragCancelled` is `DragCancelled`. */
const HANDLER_EVENT = /^on([A-Z]\w*)$/

/** A list's drag handler's name:  `whenCardDroppedOn` is a card, dropped. */
const DRAG_HANDLER_EVENT = /^(?:when|while)(\w+?)(DroppedOn|DraggedOver|DraggedOutOf)$/

/** Each drag handler's event, after its thing:  `card-dropped`, as `- on card dropped:` says it. */
const DRAG_EVENT_ENDINGS: Record<string, string> = {
  DroppedOn: "Dropped",
  DraggedOver: "DraggedOver",
  DraggedOutOf: "DraggedOut"
}

/** The core's classes a program's types stand on:  their methods are no program's events. */
const CORE_BASE_NAMES = new Set([
  "Thing",
  "View",
  "List",
  "ViewableList",
  "TwoSidedView",
  "App",
  "Page",
  "SiteBase",
  "Site",
  "Object"
])

/** The handlers that make a thing clickable:  see `SpellElement.isClickable`. */
const CLICK_HANDLERS = ["onClick", "onDoubleClick"]

/** The mouse's events that are a person's action, which waits its turn (`core.runPressed()`). */
const PRESSES = new Set(["click", "double-click", "right-click", LONG_PRESS, "center-click"])

/**
 * The cores keeping up with the page already, and their elements on the page that hold it:
 * see `SpellElement.noteInput()`.
 */
const LISTENING_CORES = new WeakMap<object, { elements: Set<object>; stop: () => void }>()

/** The browser's events a thing's handler has taken already:  a thing around it doesn't run its own too. */
const HANDLED_EVENTS = new WeakSet<Event>()

/**
 * The view whose own drawing `element` is part of, e.g. the card a `<card-image>` is drawn in -- `undefined` if none.
 * - Its drawing is its shadow root:  `element` is in it.
 * - NOT a list's items, e.g. a pile's cards:  they're its children, shown in its `<slot>`, each its own thing.
 * - Free rather than a member:
 *   an element's members can't take a name a type's method might have (`TSWriter.ELEMENT_MEMBERS`).
 */
function viewDrawing(element: HTMLElement): SpellElement | undefined {
  const root = element.getRootNode()
  const view = root instanceof ShadowRoot ? SpellElement.componentOf(root.host) : undefined
  return view?.currentThing ? view : undefined
}

/** The core's own list classes:  a dropped-on list's details stop at its family's type, below them. */
const BASE_LIST_NAMES = new Set(["ViewableList", "List", "Observable", "Object"])

/**
 * Does view class `Class`'s element show its thing's drawing as its children, in its `<slot>`?
 * - An app's does (core's `App.drawsInItsChildren`):  `core.drawThing()` hands its drawing over as our children,
 *   so the project's styles, around the app, still reach it.
 */
function drawsInItsChildren(Class: Function): boolean {
  return (Class as { drawsInItsChildren?: boolean }).drawsInItsChildren === true
}

/**
 * Each moment a list's drag handler is for:  the end of its method's name, e.g. `whenCardDraggedOver`.
 * - spell-parser's `DragHandler` names them the same.
 */
type DragMoment = "DraggedOver" | "DraggedOutOf" | "DroppedOn"

/** The page events a drag sends, by their key in core's messages:  each language names them (epic `language` P67). */
type PageEventKey =
  | "dragged-over-event"
  | "dragged-out-event"
  | "dropped-event"
  | "file-dragged-over-event"
  | "file-dragged-out-event"
  | "file-dropped-event"
  | "folder-dropped-event"

/** `ui-dragged-over`'s detail:  the same keys for every type, so a page script needs none of the program's names. */
type OverDetail = {
  /** what's dragged, e.g. the card */
  thing: object
  /** the list it's over, e.g. the pile */
  list: object
  /** where the pointer is, from the window's left */
  x: number
  /** where the pointer is, from the window's top */
  y: number
}

/** How long a moving drag's page events wait between two:  at most one every 100ms (Q77). */
const DRAG_EVENT_LIMIT = 0.1

/** A `Queued`'s moment for the limit:  100ms from the ask. */
function afterTheLimit(run: () => void): () => void {
  const wait = E.after(DRAG_EVENT_LIMIT, run)
  return () => wait.cancel()
}

/** How long files from the desktop may be gone before they've left:  the browser's flicker inside us (Q77). */
const FILES_LINGER = 0.1

/**
 * The element events a view carries to its program (`carryElementEvents()`):  `<ui-uploader>`'s, by their names.
 * - A name added here reaches a program's `when <name>:` the same way, the `ui-` left off.
 */
const BRIDGED_EVENTS = [
  "ui-file-dragged-over",
  "ui-file-dragged-out",
  "ui-folder-dragged-over",
  "ui-folder-dragged-out",
  "ui-file-dropping",
  "ui-file-dropped",
  "ui-folder-dropping",
  "ui-folder-dropped",
  "ui-uploading",
  "ui-upload-progress",
  "ui-uploaded",
  "ui-upload-failed"
]

/** The element whose events `BRIDGED_EVENTS` are, for their names in the page's languages. */
const BRIDGED_TAG = "ui-uploader"

/**
 * Every name `BRIDGED_EVENTS` go by on the page, each to its English name:
 * `ui-uploading` => `ui-uploading`, Spanish `es-subiendo` => `ui-uploading` (Spell UI's `localizedEventNames()`).
 * - Read as a view connects:  a Spanish program's language is the page's before it runs.
 */
function bridgedEventNames(): Map<string, string> {
  const names = new Map<string, string>()
  for (const name of BRIDGED_EVENTS) {
    names.set(name, name)
    // no runtime yet, no page language:  English names alone
    if (!("vocabulary" in UI)) continue
    for (const localized of UI.vocabulary.localizedEventNames(BRIDGED_TAG, name)) names.set(localized, name)
  }
  return names
}

/** The element events a view has carried to its program:  a view around it leaves them alone. */
const ELEMENT_EVENTS_HEARD = new WeakSet<Event>()

/** The browser's file drag events a view has taken:  a view around it leaves them alone. */
const FILES_HEARD = new WeakSet<Event>()

/** `via` in a desktop drop's detail, as `<ui-uploader>`'s word for a drop on it. */
const FILE_VIA = "drop"

/** A view's rules for desktop files, `can take a file when:` and `can take a folder when:` (`takesDropped()`). */
const FILE_RULES = ["canTakeFile", "canTakeFolder"] as const

/** Every line that makes a view take desktop files:  its timing, item and moment (`fileHandlerFor()`). */
const FILE_HANDLERS: ReadonlyArray<["when" | "while", "File" | "Folder", DragMoment]> = [
  ["when", "File", "DraggedOver"],
  ["when", "File", "DraggedOutOf"],
  ["when", "File", "DroppedOn"],
  ["while", "File", "DraggedOver"],
  ["when", "Folder", "DroppedOn"]
]
