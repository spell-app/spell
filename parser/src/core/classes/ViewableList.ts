// its live values guarded:  a write one makes to what it read never runs it again
import { h } from "spell/parser/core/liveValues"
import type { Drawing } from "spell/parser/core/drawing"
import { core } from "spell/parser/core/core"
import { VIEW_MARK } from "spell/parser/core/core.types"
import { noAbilities } from "spell/parser/core/abilities"
// Import directly to avoid circular import
import { List } from "./List"
import { Thing } from "./Thing"

/**
 * `ViewableList`:  a `List` drawn as its own custom element, its items inside it --
 * what `a pile is a viewable list of cards` extends.
 * - Its element holds its items' elements as its CHILDREN, e.g. `<game-pile>` holding `<game-card>`s:
 *   the same shape in a program and in hand-written HTML.
 * - Two drawings, each overridable (epic `spanish` P20):
 *   - `draw()`, spell's `to draw it`:  the WRAPPER around its items, in the element's shadow root,
 *     with a `<slot>` where its items show -- just the slot, by default, so the wrapper itself shows nothing
 *   - `drawEachItem(item)`, spell's `to draw each item`:  the wrapper each item is drawn in --
 *     by default just the item's own drawing, or its text when it can't draw
 *   - Each in its own error boundary:  one that throws shows a stand-in, and the rest keeps drawing.
 * - Spell writes the slot `<children/>`, and compiles it to the web's `<slot>`.
 *   - A second, named place, `<children name="header"/>`, is filled by children written `in="header"`
 *     (`slot="header"` on the page).
 *   - The list's own items always go in the unnamed one.
 * - The element comes from `core.defineElement()`, as a `View`'s does.
 * - Everything else as a `List`.
 */
export class ViewableList<T = unknown> extends List<T> {
  /**
   * May a page let people drop a thing on our lists?  `- it is droppable` says yes, or `- on card dropped:`
   * (epic `outline-spell` P28, `debut` P27).
   * - Even then, only what the list will take:  its `can take` rule, `- droppable when ...`.
   */
  static droppable = false

  /** May a page let people drag our lists themselves?  `- it is draggable` -- see `View.draggable`. */
  static draggable = false

  /** May a page let people click our lists?  `- it is clickable`, or its `- on click:` -- see `View.clickable`. */
  static clickable = false

  /** May a page let people select our lists?  `- it is selectable` -- see `View.selectable`. */
  static selectable = false

  /**
   * Do our items drag by our own rule?  `- its cards are draggable when the card is face up` says yes (epic `debut`
   * P27):  a card needs no `draggable` of its own while a pile holds it.
   */
  static itemsDraggable = false

  static {
    noAbilities(this)
  }

  /**
   * How many seconds the pointer rests before dragged items move into place, if people may reorder our items:
   * `- its items can be reordered` says 2, `... after 1.5 seconds` 1.5 (epic `outline-spell` P30).
   * - `undefined`:  they may not.
   * - A page may say otherwise for one list:  its element's `move-delay`.
   */
  static reorderItemsAfter: number | undefined = undefined

  /**
   * Our items people have selected on the page, in our order (epic `outline-spell` P29).
   * - Spell's `the selection of the tasks`.
   * - Only items whose type says `can be selected`:  the page selects them as people click (`select()`).
   * - An item taken out of us leaves it too.
   * - Tracked:  a drawing showing it, e.g. a property editor's `value`, follows each change.
   * - A plain array, not a `List`, which every list word reads:
   *   - so a form or property editor edits them all at once
   *     (`<ui-property-editor value={the selection of the tasks}>`)
   *   - and the items stay ours:  being selected never moves them out of us
   * - The page's alone:  never saved, nor sent to a program running elsewhere.
   */
  get selection(): T[] {
    const chosen = this.getState<T[]>("selection") ?? []
    return [...this].filter((item) => chosen.includes(item))
  }

  /** SIDE EFFECT:  select `items`, those of ours, instead of what was selected -- see `selection`. */
  select(items: Iterable<T>): void {
    this.setState("selection", [...items])
  }

  /**
   * Its outside, with a `<slot>` where its items show -- by default the slot, and its placeholder while it's empty.
   * - Override it, e.g. `to draw it:  return <div class="pile"><children/></div>`:
   *   spell's `<children/>` is the web's `<slot>`, compiled to `h("slot")`.
   *   An override draws its own placeholder, if it wants one:  `{draw its placeholder}`.
   * - Its items are NOT drawn here:  they're its element's children -- see `core.drawThing()`.
   */
  draw(): Drawing {
    // the placeholder in a function of its own:  only it re-runs as the list empties and fills
    return [() => (this.isEmpty ? this.drawItsPlaceholder() : undefined), (h("slot") as unknown as () => Drawing)()]
  }

  /**
   * `item` drawn as one of ours -- by default its own drawing (`core.drawThing()`), or its text when it can't draw.
   * - Override it to wrap each item, e.g. `to draw each item:  return <div class="spot">{draw the card}</div>`.
   * - What `core.drawItems()` draws each item with, so each sits in our element's slot.
   * - A thing with no `to draw` of its own draws nothing:  our own `to draw` may draw it instead, as Tic-Tac-Toe's board
   *   draws each square as a button, with no `<children/>` for them to show in (epic `language` T84).
   *   Its `draw()` would throw, a stand-in and an error on the console for each of them.
   */
  drawEachItem(item: T): Drawing {
    if (item instanceof Thing && item.draw === Thing.prototype.draw) return null
    return core.drawThing(item) ?? (item == null ? null : String(item))
  }
}

// what tells a view class from another copy of the runtime's -- see `VIEW_MARK`
Object.defineProperty(ViewableList.prototype, VIEW_MARK, { value: true })
