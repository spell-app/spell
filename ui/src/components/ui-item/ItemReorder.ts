import { Dragging } from "spell/util/Dragging"
import type { DragMark } from "./UIItem"

/****************
 * ### `ItemReorder`
 * Moving an owner's items into a new order, `reorderable`:  `<ui-toolbar>`'s row (the editor's file tabs, epic
 * `editor` T145) and `<ui-list>`'s items, top to bottom.
 * - By the pointer:  pressed on an item and dragged along the items (`Dragging`, following nothing):  the one dragged
 *   dimmed (`:state(dragged)`), a line where it would land, before or after the item under the pointer
 *   (`:state(drop-before)`, `:state(drop-after)`).  Escape puts it back.
 * - By the keyboard:  Alt with the arrow along the items (Alt+Up / Alt+Down down a list, Alt+Left / Alt+Right along a
 *   row, mirrored right to left), focus in an item:  it moves past the next one that way.
 * - Either way the owner sends `ui-item-dropped`, `{ item, target, place }`:  `item` is to go `place` (`before` or
 *   `after`) `target`, another of its items.  It moves nothing:  the page does, as the items are its own.
 * - Plain DOM, no state but the drag's:  the owner hands it its items, as drawn, and how to send.
 ****************/
export class ItemReorder {
  constructor(private readonly options: ReorderOptions) {}

  /** A press, `event` its `pointerdown`, on one of the items:  a drag along them once it moves. */
  press(event: PointerEvent) {
    if (event.button !== 0) return
    const items = this.options.items()
    const item = innermostItem(event, items) as HTMLElement | undefined
    if (!item) return
    const from = items.indexOf(item)
    let target: Element | undefined
    const markTarget = (next: Element | undefined) => {
      if (next === target) return
      mark(target, undefined)
      target = next
      if (target) mark(target, items.indexOf(target) > from ? "after" : "before")
    }
    const end = () => {
      markTarget(undefined)
      mark(item, undefined)
    }
    const vertical = this.options.isVertical()
    new Dragging(item, event, {
      carried: [item],
      follows: false,
      placing: (x, y) => {
        mark(item, "dragged")
        const at = vertical ? y : x
        // the item under the pointer, by its box along the items
        const over = items.find((each) => {
          const box = this.options.boxOf(each)?.getBoundingClientRect()
          if (!box || box.width <= 0) return false
          return vertical ? at >= box.top && at < box.bottom : at >= box.left && at < box.right
        })
        markTarget(over === item ? undefined : over)
      },
      onDrop: () => {
        const landed = target
        const place = landed && items.indexOf(landed) > from ? "after" : "before"
        end()
        if (landed) this.options.send({ item, target: landed, place })
      },
      onCancel: end
    })
  }

  /**
   * A key, `event` its `keydown`:  Alt and an arrow along the items, focus in one of them, moves it past its
   * neighbour that way;  true when it did (the event is used up).
   * - Never from a text field:  Alt and an arrow moves its caret by a word there.
   */
  key(event: KeyboardEvent): boolean {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false
    const step = this.stepOf(event)
    if (!step) return false
    const path = event.composedPath()
    if (path.some((at) => isTextField(at))) return false
    const items = this.options.items()
    const item = innermostItem(event, items)
    if (!item) return false
    const target = items[items.indexOf(item) + step]
    if (!target) return false
    event.preventDefault()
    this.options.send({ item, target, place: step > 0 ? "after" : "before" })
    return true
  }

  /** The way `event`'s arrow goes along the items:  1 on, -1 back, 0 for any other key. */
  private stepOf(event: KeyboardEvent): number {
    if (this.options.isVertical()) return event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
    const backwards = this.options.isRightToLeft?.() ?? false
    if (event.key === "ArrowRight") return backwards ? -1 : 1
    if (event.key === "ArrowLeft") return backwards ? 1 : -1
    return 0
  }
}

/** What an owner hands `ItemReorder`. */
export type ReorderOptions = {
  /** Its items, in order, as drawn:  those it may move and move past. */
  items(): Element[]
  /** `item`'s box on the page:  where the pointer is over it. */
  boxOf(item: Element): Element | undefined
  /** Its items run top to bottom, not along a row. */
  isVertical(): boolean
  /** A row that runs right to left. */
  isRightToLeft?(): boolean
  /** Send `ui-item-dropped`. */
  send(detail: ItemDropped): void
}

/** `ui-item-dropped`'s detail:  `item` is to go `place` `target`. */
export type ItemDropped = { item: Element; target: Element; place: "before" | "after" }

/** Mark `element`, an item, in the drag:  dragged, or where it lands beside it;  `undefined` clears it. */
function mark(element: Element | undefined, dragMark: DragMark | undefined) {
  const component = (element as (Element & { component?: { dragMark?: DragMark } }) | undefined)?.component
  if (component) component.dragMark = dragMark
}

/**
 * The item `event` came through, innermost first, when it's one of `items`:  `undefined` when it's another owner's,
 * a sub-list's item inside one of them.
 */
function innermostItem(event: Event, items: Element[]): Element | undefined {
  const item = event.composedPath().find((at) => {
    const component = (at as Element & { component?: object }).component
    return !!component && "dragMark" in component
  }) as Element | undefined
  return item && items.includes(item) ? item : undefined
}

/** Is `at` a box people type in, where Alt and an arrow moves the caret? */
function isTextField(at: EventTarget): boolean {
  if (!(at instanceof HTMLElement)) return false
  if (at.isContentEditable || at instanceof HTMLTextAreaElement) return true
  return at instanceof HTMLInputElement && !NOT_TEXT.has(at.type)
}

/** Input types that aren't typed in. */
const NOT_TEXT = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"])
