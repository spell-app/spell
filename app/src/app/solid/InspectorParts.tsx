import { For, Loading, Show, createEffect, createMemo, createProjection, createSignal, untrack } from "solid-js"
import type { JSX } from "@solidjs/web"

import { flatParentFor, scrollIntoSight, scrollingBoxFor, withArticle } from "spell/util"
import { editor, runtimeCore } from "spell/app/app/editor"
import { editorPrefs } from "spell/app/app/editorPrefs"
import { appTexts, type AppTextKey } from "spell/app/app/ui/AppTexts"
import { SpellElement } from "spell/app/app/runner/SpellElement"
import {
  ACTION_ICON,
  Inspector,
  isThing,
  itemsOf,
  partKeysFor,
  type InspectorCardId,
  type PartRow,
  type SlicePlace
} from "./Inspector"
import { LazyCodeMirror } from "./LazyCodeMirror"
import type { TestResult } from "spell/parser/core"
import { InspectorActions, type InspectorAction } from "./InspectorActions"
import { enabledWhenInSource, escapeForRegExp, type WrittenEvent } from "./InspectorSource"
import { PartEdits } from "./PartEdits"
import { PartSlots } from "./PartSlots"
import { chooseRow, treeChoosesRows, whenRowToggled } from "./treeRows"
import { on } from "./on"

import "./CodeCard.css"

/****************
 * ### `<InspectorCard>`
 * One of the Inspector's cards:  a pane (`<ui-panel appearance="pane">`), ONE bar over its body.
 * - The bar:  the chevron, then `bar` (the card's tabs, or what's selected), then its `actions`, then its ✕ (`onClose`).
 * - The chevron folds the card to its bar, or unfolds it (`Inspector.toggleFolded()`), which remembers.
 * - No ✕:  a card isn't hidden on its own;  the top bar's Inspector button shows and hides the whole column
 *   (Owen, 2026-11-15, epic `editor` T78:  "no need to hide the sections of the inspector sidebar separately").
 * - The body scrolls by itself, and is drawn only while the card is unfolded.
 * - `locked`:  folded for good, with no chevron, its bar alone (`<NoCodeCard>`).
 ****************/
export function InspectorCard(props: {
  /** Which card. */
  panel: InspectorCardId
  /** Folded, and can't be unfolded:  no chevron, no body. */
  locked?: boolean
  /** What a screen reader calls it. */
  label: string
  /** What the bar says:  `<ui-item>`s, or `slot="title"`. */
  bar?: JSX.Element
  /** Its own buttons, at its bar's right:  `slot="right"`. */
  actions?: JSX.Element
  /**
   * Its ✕, last in its bar, as the file bar's and the compiled code's:  the panel's own (`<ui-panel closable>`,
   * T95, T145), named `closeLabel`;  what a click on it does.
   */
  onClose?: () => void
  /** Its ✕'s name and tooltip. */
  closeLabel?: string
  /** The body's class. */
  class?: string
  /** The body. */
  children?: JSX.Element
}): JSX.Element {
  const isFolded = () => props.locked || Inspector.isFolded(props.panel)
  const setFolded = (folded: boolean) => {
    if (folded !== isFolded()) Inspector.toggleFolded(props.panel)
  }
  return (
    <ui-panel
      appearance="pane"
      class={["InspectorCard", { folded: isFolded(), locked: props.locked }]}
      data-panel={props.panel}
      label={props.label}
      collapsible={props.locked ? undefined : ""}
      fold-icon="start"
      open={isFolded() ? "false" : undefined}
      closable={props.onClose ? "" : undefined}
      close-label={props.closeLabel}
      ref={(panel: HTMLElement) => {
        on("ui-dismissed", () => props.onClose?.())(panel)
        // its own:  a row of a tree inside it sends these too
        on("ui-closing", (event) => {
          if (event.target === panel) setFolded(true)
        })(panel)
        on("ui-opening", (event) => {
          if (event.target === panel) setFolded(false)
        })(panel)
      }}
    >
      <ui-toolbar slot="actions" appearance="segmented link header" tabs="" shrinkable="" label={props.label}>
        {props.bar}
        {props.actions}
      </ui-toolbar>
      <Show when={!isFolded()}>
        <div class={["Inspector", "InspectorSection", props.class]}>{props.children}</div>
      </Show>
    </ui-panel>
  )
}

/**
 * The running app's parts (reactive):  walked again whenever its drawing changes, once a frame at most.
 * - Then what was selected is selected again, if it was redrawn (`Inspector.restoreSelection()`).
 * - Call it in a component:  it watches the app while the component lives.
 */
export function appParts(): () => PartRow[] {
  const [redrawn, setRedrawn] = createSignal(0)
  createEffect(
    () => Inspector.area,
    (area) => {
      if (!area) return
      let frame = 0
      const observer = new MutationObserver(() => {
        frame ||= requestAnimationFrame(() => {
          frame = 0
          observeShadowRoots(area)
          setRedrawn((count) => count + 1)
        })
      })
      // a drawn thing draws in its own shadow root, which a watch on the page never sees into:  each is watched too
      const observeShadowRoots = (root: ParentNode): void => {
        for (const element of root.querySelectorAll("*")) {
          if (!element.shadowRoot) continue
          observer.observe(element.shadowRoot, { childList: true, subtree: true })
          observeShadowRoots(element.shadowRoot)
        }
      }
      observer.observe(area, { childList: true, subtree: true })
      observeShadowRoots(area)
      return () => {
        observer.disconnect()
        cancelAnimationFrame(frame)
      }
    }
  )
  const rows = createMemo(() => {
    redrawn()
    const area = Inspector.area
    return area ? Inspector.partsIn(area) : []
  })
  // what was selected comes back, once the app's drawn again:  only a redraw runs it, so what it reads
  // (the selection, the trail) it reads as it is now, untracked on purpose
  createEffect(rows, (rows) => {
    untrack(() => Inspector.restoreSelection(rows))
  })
  return rows
}

/****************
 * ### `<InspectorViews>`
 * The Inspector's bottom card:  the running app as ONE tree (`<ui-tree>`), with what it draws and what it doesn't.
 * - It's an `<InspectorCard>`:  the chevron, its name, then its actions.
 * - The header's magnifying glass opens a filter in that same row:  no new row until you ask for it.
 *   Esc or the glass again closes it, and the tree is as it was (`filter`).
 * - The header's double chevron closes every row, or opens them all.
 * - The header's sort puts each row's parts in document order, by name or by type, remembered (`ViewsOrder`).
 * - A new selection unfolds it, and its row comes into view (`<PartsTree>`;  Owen, 2026-11-16, epic `editor` I206:
 *   "Selecting a card should expand the views panel and scroll so the card is visible").
 * - What the app holds but doesn't draw, the deck say, is a row where it's held, its icon an eye with a slash:
 *   a click shows it in the Inspector (`<HiddenItem>`).
 ****************/
export function InspectorViews(props: {
  /** The app's parts (`appParts()`). */
  rows: readonly PartRow[]
}): JSX.Element {
  const [filter, setFilter] = createSignal<string>()
  const nodes = createMemo(() => sortedNodes(nodesFor(props.rows), viewsOrder()))
  const parents = () => {
    const walk = (list: readonly PartNode[]): PartNode[] =>
      list.flatMap((node) => (node.children.length ? [node, ...walk(node.children)] : []))
    return walk(nodes())
  }
  const isAllFolded = () => parents().length > 0 && parents().every((node) => !isRowOpen(node))
  const toggleFilter = () => setFilter((text) => (text === undefined ? "" : undefined))
  return (
    <InspectorCard
      panel="views"
      label={appTexts.text("inspectorParts")}
      class="InspectorViews"
      bar={
        <Show when={filter() !== undefined} fallback={<span slot="title">{appTexts.text("inspectorParts")}</span>}>
          <ui-input
            slot="title"
            class="InspectorFilter"
            size="small"
            aria-label={appTexts.text("inspectorFilter")}
            placeholder={appTexts.text("inspectorFilter")}
            ref={(input: HTMLElement) => {
              on<{ value: string }>("ui-typed", (event) => setFilter(event.detail.value))(input)
              input.addEventListener("keydown", (event) => {
                if (event.key === "Escape") setFilter(undefined)
              })
              queueMicrotask(() => input.focus())
            }}
          />
        </Show>
      }
      actions={
        <>
          <ViewsSort />
          <ui-icon
            slot="right"
            name="search"
            link=""
            label={appTexts.text("inspectorFilter")}
            title={appTexts.text("inspectorFilter")}
            onClick={toggleFilter}
          />
          <Show when={parents().length}>
            <ui-icon
              slot="right"
              name={isAllFolded() ? "angle double down" : "angle double up"}
              link=""
              label={appTexts.text(isAllFolded() ? "inspectorExpandAll" : "inspectorCollapseAll")}
              title={appTexts.text(isAllFolded() ? "inspectorExpandAll" : "inspectorCollapseAll")}
              onClick={() => setRowsOpen(parents(), isAllFolded())}
            />
          </Show>
        </>
      }
    >
      <PartsTree rows={props.rows} nodes={nodes()} filter={filter()} />
    </InspectorCard>
  )
}

/****************
 * ### `<PartsTree>`
 * The running app as a tree (`<ui-tree>`):  its parts, nested as they are in the app, and what it holds but doesn't draw.
 * - A part is a drawn thing or a Spell UI element (`Inspector.isPart()`);  the elements between them are skipped.
 * - A row says what a person would (`Inspector.rowWordsFor()`), how it's written in its tooltip.
 * - Clicking a row selects that part, and Shift, Command or Control several, as in the app.
 * - A part with parts inside closes;  what's closed is remembered with the project.
 * - What's not drawn (`<deck "deck" hidden />`, or a thing no tag draws):  a row inside the row of what holds it,
 *   before what that draws, muted, an eye with a slash its icon (Owen, 2026-11-16, epic `editor` T96:  "Instead of
 *   Not Drawn at the end of views, put hidden items in document order with the \"hidden\" icon").
 *   - A click inspects the thing (`Inspector.inspectThing()`).
 *   - What nothing drawn holds (a top-level thing):  a row at the tree's top, after the app.
 ****************/
function PartsTree(props: { rows: readonly PartRow[]; nodes: readonly PartNode[]; filter?: string }): JSX.Element {
  const shown = () => shownIn(props.nodes)
  // what's selected, however it came to be:  the rows around it open, so its row can be seen
  // the part whose row should come into view:  a new one for each new selection, so only that scrolls the tree;
  // a thing reached along a trail (the deck, a hidden row) isn't its base's row:  that row isn't revealed;
  // a part with no row of its own (a card's picture, drawn inside the card):  the row of the part it's in (I206)
  const revealing = createMemo(
    (): Revealing => {
      const selected = Inspector.selected?.element
      const isTrail = (Inspector.inspected?.crumbs.length ?? 1) > 1
      return { element: selected && !isTrail ? rowPartFor(props.nodes, selected) : undefined }
    },
    { equals: (a, b) => a.element === b.element }
  )
  // which rows show as selected, and which one comes into view:  ONE check per selection, not one per row
  // (epic `solid-2-final` P30):  a row reads its own part's mark, so a selection runs again only the rows it changed
  const marks = createProjection<RowMarks>((draft) => {
    const next: RowMarks = {}
    const parts = Inspector.allSelected
    const selected = parts.length > 1 ? parts.map((part) => part.element) : [Inspector.inspected?.element]
    for (const element of selected) if (element) next[rowKeyFor(element)] = SELECTED_ROW
    const shown = revealing().element
    if (shown) next[rowKeyFor(shown)] = SELECTED_ROW | REVEALED_ROW
    for (const key of Object.keys(draft)) if (!(key in next)) delete draft[key]
    for (const [key, mark] of Object.entries(next)) if (draft[key] !== mark) draft[key] = mark
  }, {})
  createEffect(revealing, ({ element }) => {
    // once this update's done:  folds written while a selection settles redrew the app's pane (I18)
    if (element) queueMicrotask(() => openRowsAround(props.nodes, element))
  })
  // what's not drawn, by what holds it:  `undefined` for what nothing drawn holds
  const hidden = createMemo(() => {
    const core = runtimeCore()
    if (!core) return new Map<object | undefined, object[]>()
    const drawn = props.rows.map((row) => SpellElement.thingOf(row.element)).filter((thing) => !!thing)
    return hiddenThings(
      core.things.topLevel().map(({ thing }) => thing),
      drawn,
      core,
      viewsOrder()
    )
  })
  const hiddenIn = (holder: object | undefined) => hidden().get(holder) ?? []
  return (
    <Show when={props.rows.length} fallback={<p class="InspectorTip">{appTexts.text("inspectorNoParts")}</p>}>
      <ui-tree
        class="InspectorTree"
        // the rows a scrolled row is inside, as one line at the top:  `Solitaire › Grid › StockPile`
        sticky-path=""
        choose="many"
        label={appTexts.text("inspectorParts")}
        filter={props.filter ?? ""}
        ref={treeChoosesRows}
      >
        <For each={props.nodes} keyed={(node) => node.element}>
          {(node) => <PartItem node={node()} shown={shown} revealing={revealing} marks={marks} hiddenIn={hiddenIn} />}
        </For>
        <For each={hiddenIn(undefined)}>{(thing) => <HiddenItem thing={thing} hiddenIn={hiddenIn} />}</For>
      </ui-tree>
    </Show>
  )
}

/**
 * What the app holds but doesn't draw, by its holder:  the thing whose stored property (or list) holds it,
 * `undefined` for a top-level thing nothing holds.
 * - Found from `roots` (its top-level things) and what it draws:  each one's stored properties' things,
 *   and a list's items, all the way down;  the nearest holder wins.
 * - So it's only what the app keeps, the deck say:  never a thing made and let go of,
 *   e.g. the card a foundation makes to draw its placeholder's picture
 *   (`the picture of a new card whose rank is ace ...`).
 * - Each holder's in `order`, as the tree's rows are.
 * - Reads stored values only:  no program code runs.
 */
function hiddenThings(
  roots: readonly object[],
  drawn: readonly object[],
  core: NonNullable<ReturnType<typeof runtimeCore>>,
  order: ViewsOrder
): Map<object | undefined, object[]> {
  const holders = new Map<object, object | undefined>()
  // breadth first, so a thing's holder is the nearest
  const queue: [object, object | undefined][] = [...drawn, ...roots].map((thing) => [thing, undefined])
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [thing, holder] = next
    if (holders.has(thing)) continue
    holders.set(thing, holder)
    for (const property of core.things.propertiesOf(thing as never)) {
      if (property.computed) continue
      const value = (thing as Record<string, unknown>)[property.name]
      if (isThing(value)) queue.push([value, thing])
    }
    for (const item of itemsOf(thing) ?? []) if (isThing(item)) queue.push([item, thing])
  }
  const byHolder = new Map<object | undefined, object[]>()
  const things = core.things.all().filter((thing) => holders.has(thing) && !drawn.includes(thing))
  for (const thing of sortedThings(things, order)) {
    const holder = holders.get(thing)
    byHolder.set(holder, [...(byHolder.get(holder) ?? []), thing])
  }
  return byHolder
}

/****************
 * ### `<HiddenItem>`
 * A row for a thing the app holds but doesn't draw:  muted, an eye with a slash its icon (epic `editor` T96).
 * - A click inspects it (`Inspector.inspectThing()`).
 * - What it holds that isn't drawn either, inside it.
 ****************/
function HiddenItem(props: { thing: object; hiddenIn: (holder: object) => object[] }): JSX.Element {
  const label = () => Inspector.thingLabel(props.thing, "", null)
  return (
    <ui-tree-item
      class="InspectorHiddenRow"
      icon="eye slash outline"
      label={label()}
      title={appTexts.text("inspectorHidden")}
      selected={Inspector.inspected?.value === props.thing}
      ref={chooseRow(() => Inspector.inspectThing(props.thing))}
    >
      <span slot="label">{label()}</span>
      <For each={props.hiddenIn(props.thing)}>{(thing) => <HiddenItem thing={thing} hiddenIn={props.hiddenIn} />}</For>
    </ui-tree-item>
  )
}

/**
 * The part among `nodes` whose row shows `element`:  itself, else the nearest part it's drawn inside,
 * across shadow roots (a card's `<card-image>`, drawn in the card's own drawing, has no row:  the card's is it).
 * - `undefined`:  none of them holds it.
 */
function rowPartFor(nodes: readonly PartNode[], element: Element): Element | undefined {
  const rowParts = new Set<Element>()
  const gather = (list: readonly PartNode[]) =>
    list.forEach((node) => {
      rowParts.add(node.element)
      gather(node.children)
    })
  gather(nodes)
  for (let at: Element | undefined = element; at; at = flatParentFor(at)) if (rowParts.has(at)) return at
  return undefined
}

/** Open the rows around `element`'s, among `nodes`, in one change:  its row then scrolls into view. */
function openRowsAround(nodes: readonly PartNode[], element: Element): void {
  const around = rowsAround(nodes, element)
  if (around?.some((node) => !isRowOpen(node))) setRowsOpen(around, true)
}

/** The rows around `element`'s, outermost first:  `undefined` if it isn't among `nodes`. */
function rowsAround(nodes: readonly PartNode[], element: Element): PartNode[] | undefined {
  for (const node of nodes) {
    if (node.element === element) return []
    const inside = rowsAround(node.children, element)
    if (inside) return [node, ...inside]
  }
  return undefined
}

/** One part's row, with the parts inside it. */
function PartItem(props: {
  node: PartNode
  shown: () => Element[]
  revealing: () => Revealing
  /** Which rows show as selected, and which comes into view, by part (`rowKeyFor()`):  each row reads its own. */
  marks: RowMarks
  /** What's held but not drawn, by its holder:  this part's thing's go first among its rows. */
  hiddenIn: (holder: object | undefined) => object[]
}): JSX.Element {
  const words = () => Inspector.rowWordsFor(props.node.element)
  const mark = () => props.marks[rowKeyFor(props.node.element)] ?? 0
  const hidden = () => {
    const thing = SpellElement.thingOf(props.node.element)
    return thing ? props.hiddenIn(thing) : []
  }
  // a thing made as the program runs is a pill, as the Inspector shows it;  markup the program wrote stays words (Owen)
  const isThingRow = () => !!SpellElement.thingOf(props.node.element)
  // its empty slots (T150), again as the parts inside it change:  one filled loses its row
  const emptySlots = createMemo(() => {
    void props.node.children
    return PartEdits.slotsOf(props.node.element)
  })
  // the row, set by its ref:  a ref callback has no owner, so the effect below lives here, not in it
  let row: Element | undefined
  // selected from elsewhere, a click in the code or the app:  its row comes into view,
  // again once the rows around it open (`openRowsAround()`), as it was hidden till then;
  // a row opened or closed by hand never scrolls the tree (I27)
  createEffect(
    () => {
      // only the row coming into view reads what's revealing:  every other row stays put as a selection changes
      if (!(mark() & REVEALED_ROW)) return false
      const wanted = props.revealing()
      return wanted.element === props.node.element && revealed() !== wanted && { wanted, folds: rowOpenings() }
    },
    (isRevealing) => {
      if (isRevealing && row) requestAnimationFrame(() => revealRow(row!, isRevealing.wanted))
    }
  )
  return (
    <ui-tree-item
      icon={Inspector.iconFor(props.node.element)}
      label={words().label}
      which={words().which}
      title={words().tag}
      // selected, or what's selected is drawn inside it with no row of its own (a card's picture:  I206)
      selected={!!(mark() & SELECTED_ROW)}
      open={isRowOpen(props.node) ? "" : undefined}
      ref={(element: Element) => {
        row = element
        PartEdits.rememberRow(
          element,
          untrack(() => props.node.element)
        )
        whenRowToggled(() => toggleRow(props.node))(element)
        chooseRow((event) => Inspector.clicked(props.node.element, props.shown(), event as MouseEvent))(element)
      }}
    >
      <Show when={isThingRow()}>
        <span slot="label">
          {Inspector.thingLabel(SpellElement.thingOf(props.node.element) as object, "", props.node.element)}
        </span>
      </Show>
      <For each={hidden()}>{(thing) => <HiddenItem thing={thing} hiddenIn={props.hiddenIn} />}</For>
      <For each={emptySlots().filter((part) => PartSlots.isAtTop(part))}>
        {(part) => <SlotItem holder={props.node.element} part={part} />}
      </For>
      <For each={props.node.children} keyed={(child) => child.element}>
        {(child) => (
          <PartItem
            node={child()}
            shown={props.shown}
            revealing={props.revealing}
            marks={props.marks}
            hiddenIn={props.hiddenIn}
          />
        )}
      </For>
      <For each={emptySlots().filter((part) => !PartSlots.isAtTop(part))}>
        {(part) => <SlotItem holder={props.node.element} part={part} />}
      </For>
    </ui-tree-item>
  )
}

/**
 * A row for one of a part's empty slots, a modal's `⟨actions⟩` (epic `editor` T150):  greyed, and somewhere to drop
 * something, even when the part isn't drawn (a closed modal).
 * - Where the part draws it:  a slot at its top (`⟨header⟩`) before the rows inside it, the rest after them.
 * - Nothing to select:  a slot isn't a part until something is in it.
 */
function SlotItem(props: { holder: Element; part: string }): JSX.Element {
  return (
    <ui-tree-item
      class="InspectorSlotRow"
      icon={SLOT_ICON}
      label={`${SLOT_OPEN}${props.part}${SLOT_CLOSE}`}
      ref={(row: Element) => untrack(() => PartEdits.rememberSlotRow(row, props.holder, props.part))}
    />
  )
}

/** An empty slot's row's icon:  an empty box. */
const SLOT_ICON = "square outline"

/** The brackets round an empty slot's name, as the editor's tag pills draw them:  `⟨actions⟩`. */
const [SLOT_OPEN, SLOT_CLOSE] = ["⟨", "⟩"]

/**
 * A row of the tree:  its part, its key, and the parts inside it.
 * - `startsOpen`:  open until someone closes it (`isRowOpen()`):  a row at the top, or the program's own markup
 *   (a grid, a toolbar);  a drawn thing (a pile, a card) starts closed, so its own parts don't crowd out the rest
 *   (Owen, epic `editor` I119:  "seeing the other piles is more important than seeing what is in the stock pile")
 */
type PartNode = { element: Element; key: string; children: PartNode[]; startsOpen: boolean }

/**
 * `rows` nested, as the tree shows them.
 * - Each row's key is its part's path (`partKeysFor()`):  a row opened by hand stays open while the app draws more.
 */
function nodesFor(rows: readonly PartRow[]): PartNode[] {
  const top: PartNode[] = []
  const around: PartNode[] = []
  const keys = partKeysFor(rows)
  rows.forEach((row) => {
    const node = {
      element: row.element,
      key: keys.get(row.element)!,
      children: [],
      startsOpen: row.depth === 0 || !SpellElement.thingOf(row.element)
    }
    around.length = row.depth
    ;(around.at(-1)?.children ?? top).push(node)
    around.push(node)
  })
  return top
}

/** The parts on screen in the tree, in its order:  a closed part's own parts aren't. */
function shownIn(nodes: readonly PartNode[]): Element[] {
  return nodes.flatMap((node) => [node.element, ...(isRowOpen(node) ? shownIn(node.children) : [])])
}

/****************
 * ### `<ViewsSort>`
 * The Views card's sort, at the right of its header:  a dropdown showing only its icon, the order in use ticked.
 ****************/
function ViewsSort(): JSX.Element {
  return (
    <ui-dropdown
      slot="right"
      class="ViewsSort"
      direction="left"
      title={appTexts.text("inspectorSort")}
      aria-label={appTexts.text("inspectorSort")}
      ref={on<{ value: string }>("ui-changed", (event) => {
        const { value } = event.detail
        if (VIEWS_ORDERS.some((it) => it.id === value)) setViewsOrder(value as ViewsOrder)
        // chosen again next time:  a dropdown tells only of a new value
        const dropdown = event.currentTarget as HTMLElement & { value: string }
        queueMicrotask(() => (dropdown.value = ""))
      })}
    >
      <ui-icon slot="icon" name="sort amount down" />
      <For each={VIEWS_ORDERS}>
        {(it) => (
          <ui-item value={it.id} icon={viewsOrder() === it.id ? "check" : it.icon}>
            {appTexts.text(it.text)}
          </ui-item>
        )}
      </For>
    </ui-dropdown>
  )
}

/**
 * How the Views tree lists each row's parts:
 * - `document`:  as the app draws them
 * - `name`:  by what a row says, ignoring case
 * - `type`:  by what each is, its tag, then by name
 */
type ViewsOrder = "document" | "name" | "type"

/** Each order, as a row of `<ViewsSort>`;  `text` its words' key. */
const VIEWS_ORDERS: Array<{ id: ViewsOrder; icon: string; text: AppTextKey }> = [
  { id: "document", icon: "list ol", text: "inspectorSortDocument" },
  { id: "name", icon: "sort alphabet down", text: "inspectorSortName" },
  { id: "type", icon: "cubes", text: "inspectorSortType" }
]

/** The pref remembering the order, the same for every project. */
const ORDER_PREF = "inspector:order"
editorPrefs.declare(ORDER_PREF, { oneOf: VIEWS_ORDERS.map((it) => it.id) })

const [viewsOrder, setOrder] = createSignal<ViewsOrder>((editorPrefs.get(ORDER_PREF) as ViewsOrder) ?? "document")

/** Sort the tree by `order`;  remembered. */
function setViewsOrder(order: ViewsOrder): void {
  setOrder(order)
  editorPrefs.set(ORDER_PREF, order)
}

/** `nodes` in `order`, each row's own parts too. */
function sortedNodes(nodes: PartNode[], order: ViewsOrder): PartNode[] {
  if (order === "document") return nodes
  const words = (node: PartNode) => Inspector.rowWordsFor(node.element).label
  const typeOf = (node: PartNode) => (order === "type" ? node.element.localName : "")
  return nodes
    .map((node) => ({ ...node, children: sortedNodes(node.children, order) }))
    .sort((a, b) => typeOf(a).localeCompare(typeOf(b)) || byWords(words(a), words(b)))
}

/** The things not drawn, in `order`:  as they were made, by name, or by type, then name. */
function sortedThings(things: object[], order: ViewsOrder): object[] {
  if (order === "document") return things
  const typeOf = (thing: object) => (order === "type" ? thing.constructor.name : "")
  return [...things].sort(
    (a, b) =>
      typeOf(a).localeCompare(typeOf(b)) ||
      byWords(Inspector.thingLabel(a, "", null), Inspector.thingLabel(b, "", null))
  )
}

/** Compares two labels as people would:  ignoring case, and with numbers in order, `T2` before `T10`. */
function byWords(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })
}

/**
 * Which rows of the tree someone opened or closed, by key (reactive):  this project's, remembered.
 * - Only what was changed by hand, or opened to show what's selected:  every other row is as it starts (`startsOpen`).
 */
function rowOpenings(): Readonly<Record<string, boolean>> {
  rowsChanged()
  return (editorPrefs.get(Inspector.projectPref(ROWS_OPEN_PREF)) as Record<string, boolean> | undefined) ?? {}
}

/** Is `row` open (reactive)?  As it starts, unless someone opened or closed it. */
function isRowOpen(row: TreeRow): boolean {
  return rowOpenings()[row.key] ?? row.startsOpen
}

/** Open `row`, or close it;  remember which. */
function toggleRow(row: TreeRow): void {
  setRowsOpen([row], !isRowOpen(row))
}

/** Open, or close, every one of `rows` in one change;  remember which. */
function setRowsOpen(rows: readonly TreeRow[], open: boolean): void {
  const openings = { ...rowOpenings() }
  for (const row of rows) openings[row.key] = open
  editorPrefs.set(Inspector.projectPref(ROWS_OPEN_PREF), openings)
  setRowsChanged((count) => count + 1)
}

/** A row `isRowOpen()` can say of:  a part's (`PartNode`). */
type TreeRow = Pick<PartNode, "key" | "startsOpen">

/** Counts the changes to `rowOpenings()`, so the tree reads them again. */
const [rowsChanged, setRowsChanged] = createSignal(0)

/** The rows' marks, by part (`rowKeyFor()`):  `SELECTED_ROW`, `REVEALED_ROW` together;  a row with none isn't there. */
type RowMarks = Record<string, number>

/** A row's mark:  it shows as selected. */
const SELECTED_ROW = 1

/** A row's mark:  it's the one coming into view (shown as selected too). */
const REVEALED_ROW = 2

/** Each part's key in `RowMarks`:  a projection's keys are text. */
const rowKeys = new WeakMap<Element, string>()

/** How many parts have a key:  the next one's. */
let rowKeysMade = 0

/** `element`'s key in `RowMarks`, made the first time it's asked for. */
function rowKeyFor(element: Element): string {
  let key = rowKeys.get(element)
  if (!key) rowKeys.set(element, (key = String(rowKeysMade++)))
  return key
}

/** A part whose row should come into view, one per selection:  `<PartsTree>`'s `revealing`. */
type Revealing = {
  /** the part;  `undefined`:  none */
  element: Element | undefined
}

/**
 * The `Revealing` whose row has come into view:  nothing more to reveal till the next selection.
 * - So only a new selection scrolls the tree;  opening or closing a row by hand never does (I27).
 */
const [revealed, setRevealed] = createSignal<Revealing | undefined>()

/**
 * Scroll `row` into the tree's view, once it's drawn, for `wanted`:  only if it isn't in view already, and no jump
 * while it's partly there (`scrollIntoSight()`).
 * - The rows around it open a frame or two after their `open` is written (epic `editor` I206:  a card in a column
 *   stayed out of view, its column just opened):  so it looks again each frame, for a few, till the row has a box.
 * - The cards glide to their new heights as the selection changes (`CardGlide`):  the tree's body, taller for a
 *   moment, pulls the scroll back, so while the glide lasts each new height brings the row into view again.
 *   Only its size does:  a person scrolling the tree meanwhile isn't fought.
 * - A newer selection on the way stops it.
 */
function revealRow(row: Element, wanted: Revealing, framesLeft = REVEAL_FRAMES): void {
  if (revealed() === wanted) return
  if (!row.getClientRects().length || !row.getBoundingClientRect().height) {
    if (framesLeft > 0) requestAnimationFrame(() => revealRow(row, wanted, framesLeft - 1))
    return
  }
  scrollIntoSight(row)
  setRevealed(wanted)
  const body = scrollingBoxFor(row)
  if (!body) return
  const resized = new ResizeObserver(() => {
    if (revealed() === wanted) scrollIntoSight(row)
  })
  resized.observe(body)
  setTimeout(() => resized.disconnect(), GLIDE_WATCH_MS)
}

/** How long `revealRow()` keeps a row in view while the cards glide, ms:  their glide, and the wait before it. */
const GLIDE_WATCH_MS = 1500

/** How many frames `revealRow()` waits for a row's box, at most. */
const REVEAL_FRAMES = 10

/**
 * The start of the pref remembering the rows someone opened or closed, a project's each.
 * - Not `inspector:folded`, the set of rows closed when every row started open:
 *   left behind, it would open them all (epic `editor` I119)
 */
const ROWS_OPEN_PREF = "inspector:rowsOpen"

/****************
 * ### `<CodeCard>`
 * The selected part's code, a card of its own under what's selected, titled Code (epic `editor` I109;
 * a band at the end of the properties card from Events In Code, P21, until Owen:  "I'm back to wanting `code` this to
 * be its own sidebar pane again"):  what it does when people touch it, then what can be done to it.
 * - A drawn thing's events, in its program's own words (`Inspector.writtenEventsOf()`):
 *   - first its abilities' conditions, a hand each:  `it can give up a card if`, its condition under it
 *     (an ability with no condition, `it can be dragged`, its words alone)
 *   - then its events, a bolt each:  `on click` as written (`when clicked` if written so), its code under it
 *   - its own `when creating ...`, as written, a bolt too:  a hook, never an action to run
 * - A Spell UI element's:  what it handles (`Inspector.eventsOf()`), `on click`, with the code it was written with.
 * - Then a thing's actions (`InspectorActions.of()`), each its signature (`<ActionSignature>`) and its code.
 * - Each one's code is the code editor on its lines of the file (`<CodeSlice>`):  typing there is typing in the file.
 * - Each drawn as the code pane draws the same block (`CodeCard.css`, epic `editor` T98):  its head a band in its part of
 *   speech's colour, what was typed a white pill on it, its code on the paper under it, a rail down its left.
 *   Code it can't find in the file shows as written, to read.
 * - Always open, with no chevron (Owen, 2026-11-16, epic `editor` I240:  "take out the collapse markers inside the
 *   code blocks, too much visual noise and leads to more horizontal scrolling");  they folded on their own before.
 * - Its header's Add Event and Add Action, icon and words (Owen, 2026-11-15, epic `editor` T79;  a bare "+" before):
 *   - Add Event:  a dropdown of the DOM's everyday events not there yet (`DEFAULT_EVENTS`), each writing an empty
 *     handler in its place (`Inspector.addEvent()`), which then takes the cursor
 *   - Add Action, beside it for every part (Owen, 2026-11-16, I197:  "Bring back (>) Add Action"):
 *     an empty action, `to "new action"` (`Inspector.addAction()`), which then takes the cursor;
 *     its name is changed as any action's is, in its signature
 *     - a thing's:  in its own type
 *     - a Spell UI element's:  in the type of the view drawing it (`Inspector.actionHomeOf()`),
 *       which is selected then, so its card shows the new action;  the element's handlers can call it (J160)
 *   - In a narrow column, their icons alone (`Inspector.css`):  the header never wraps.
 * - Each event's ✕, at its row's right (`<RemoveEventButton>`):  removes it, after asking unless ⌥ is held;  one undo.
 * - Resized and folded as the other cards are;  shown by the column while one part is selected.
 ****************/
export function CodeCard(props: {
  /** The part selected, in the app:  its events. */
  element: Element
  /** The thing selected (or the trail leads to):  its actions. */
  thing?: object
}): JSX.Element {
  // the element itself, told only when it's another:  what's inspected is worked out again as each key is typed, a new
  // object around the same element, and the rows read again then took a place from the last compile against the text
  // as it is now (epic `editor` I220:  after an edit and ⌘Z, `on click`'s row read as its `if` line)
  const shownElement = createMemo(() => props.element)
  const rows = createMemo((): EventRow[] => {
    const element = shownElement()
    // read again as a handler's added (`justAdded`) and as each run ends, when where the compiler says each is matches
    // the text;  not on every key typed in one:  each row's editor follows its lines
    void Inspector.justAdded
    void editor.programRuns
    return untrack(() => {
      if (!Inspector.isDrawnThing(element)) {
        const handlers = Inspector.writtenHandlersOf(element)
        return Inspector.eventsOf(element).map((event) => eventRow(event, handlers[event] ?? ""))
      }
      return Inspector.writtenEventsOf(element).map((row) => ({ ...row, key: row.words }))
    })
  })
  const actions = createMemo(() => {
    // read again as each run ends:  a live edit keeps the thing, and an action added (Add Action) is its type's then
    void editor.programRuns
    const core = runtimeCore()
    return core && props.thing && isThing(props.thing)
      ? InspectorActions.of(props.thing, core, editor.programWords)
      : []
  })
  // a thing's own type;  a Spell UI element's, the view drawing it (I197)
  const actionHome = () => (props.thing && isThing(props.thing) ? props.thing : Inspector.actionHomeOf(props.element))
  const addable = () =>
    DEFAULT_EVENTS.filter((event) => !rows().some((row) => row.key === event || sameWords(row.words, onWords(event))))
  return (
    <InspectorCard
      panel="code"
      class="InspectorCodeCard"
      label={appTexts.text("inspectorCode")}
      bar={<span slot="title">{appTexts.text("inspectorCode")}</span>}
      actions={
        <>
          <Show when={addable().length}>
            <ui-dropdown
              slot="right"
              class={["InspectorAddButton", "InspectorAddEvent"]}
              aria-label={appTexts.text("inspectorAddEvent")}
              title={appTexts.text("inspectorAddEvent")}
              onClick={(event: MouseEvent) => event.stopPropagation()}
              ref={on<{ value: string }>("ui-changed", (event) => {
                if (event.detail.value) Inspector.addEvent(props.element, event.detail.value)
              })}
            >
              <span slot="trigger" class="InspectorAddTrigger">
                <ui-icon name={EVENT_ICON} />
                <span class="InspectorAddWords">{appTexts.text("inspectorAddEvent")}</span>
              </span>
              <For each={addable()}>{(event) => <ui-item value={event}>{eventText(event)}</ui-item>}</For>
            </ui-dropdown>
          </Show>
          <Show when={actionHome()}>
            {(home) => (
              <ui-button
                slot="right"
                size="mini"
                appearance="link"
                icon={ACTION_ICON}
                class={["InspectorAddButton", "InspectorAddAction"]}
                aria-label={appTexts.text("inspectorAddAction")}
                title={appTexts.text("inspectorAddAction")}
                onClick={(event: MouseEvent) => {
                  event.stopPropagation()
                  Inspector.addAction(home(), home() === props.thing ? undefined : props.element)
                }}
              >
                <span class="InspectorAddWords">{appTexts.text("inspectorAddAction")}</span>
              </ui-button>
            )}
          </Show>
        </>
      }
    >
      <Show
        when={rows().length || actions().length}
        fallback={<p class="InspectorTip">{appTexts.text("inspectorCodeNone")}</p>}
      >
        {/* another part's rows are its own:  each reads where its code is once, as it's drawn */}
        <Show when={props.element} keyed>
          {(element) => (
            <For each={rows()} keyed={(row) => `${row.kind}|${row.key}`}>
              {(row) => <EventCode element={element} row={row()} />}
            </For>
          )}
        </Show>
        <Show when={props.thing} keyed>
          {(thing) => (
            <For each={actions()} keyed={(action) => action.name}>
              {(action) => <ActionCode thing={thing} action={action()} />}
            </For>
          )}
        </Show>
      </Show>
    </InspectorCard>
  )
}

/****************
 * ### `<NoCodeCard>`
 * The Code card while nothing's selected:  its bar alone, folded, with no chevron to unfold it (epic `editor` T69).
 * - So the card stays in the column, and selecting something only changes its size, which glides (`CardGlide`).
 * - No "+":  there's nothing to add an event to.
 ****************/
export function NoCodeCard(): JSX.Element {
  return (
    <InspectorCard
      panel="code"
      locked
      label={appTexts.text("inspectorCode")}
      bar={<span slot="title">{appTexts.text("inspectorCode")}</span>}
    />
  )
}

/** One row of the Code card's events:  an event or an ability, as written, its code, and its key. */
type EventRow = WrittenEvent & {
  /** Which it is, among the part's:  the DOM event (`click`), else its words. */
  key: string
}

/** The row for DOM event `event` (`click`):  `on click`, with `code`. */
function eventRow(event: string, code: string): EventRow {
  return { kind: "event", key: event, words: onWords(event), code }
}

/** DOM event `event`'s words:  `on click`, `on mouse down`. */
function onWords(event: string): string {
  return appTexts.text("inspectorEventHeading", { event: eventText(event) })
}

/** Are `a` and `b` the same words, whatever their spacing and case? */
function sameWords(a: string, b: string): boolean {
  return a.replace(/\s+/g, " ").toLowerCase() === b.replace(/\s+/g, " ").toLowerCase()
}

/**
 * One of a part's events or abilities:  its icon and words, then its code, in the file (`<WrittenCode>`).
 * - An event's icon a bolt;  an ability's a hand.
 * - An ability with no condition (`it can be dragged`):  its words alone.
 * - Where its code is, read once as it's drawn:  its editor follows its lines from then on.
 */
function EventCode(props: { element: Element; row: EventRow }): JSX.Element {
  // read once, as it's drawn, on purpose:  its editor follows its lines from then on
  const { isEvent, place, isAdded } = untrack(() => ({
    isEvent: props.row.kind === "event",
    place: Inspector.placeOfEvent(props.element, props.row),
    isAdded: Inspector.justAdded !== "" && sameWords(Inspector.justAdded, props.row.key)
  }))
  // once drawn:  a write while drawing is refused
  if (isAdded) queueMicrotask(() => Inspector.tookCursor())
  const hasCode = () => !!(place || props.row.code)
  return (
    <ui-section class={["InspectorEvent", "bubbly", props.row.kind]} level="3">
      <span slot="label" class="InspectorEventWords">
        <ui-icon name={isEvent ? EVENT_ICON : ABILITY_ICON} />
        <BandWords words={props.row.words} />
      </span>
      <Show when={isEvent && place}>
        <RemoveEventButton element={props.element} row={props.row} />
      </Show>
      <Show when={hasCode()}>
        <WrittenCode place={place} code={props.row.code} focus={isAdded} />
      </Show>
    </ui-section>
  )
}

/**
 * An event's or ability's words on its band, as the code pane draws its head (epic `editor` T98):
 * the first word Spell's own (`when`, `on`), the rest what was typed, a white pill (`creating solitaire`).
 * - One word alone (`draggable`):  the pill alone.
 */
function BandWords(props: { words: string }): JSX.Element {
  const split = () => /^(\S+)\s+(.+)$/s.exec(props.words.trim())
  return (
    <Show when={split()} fallback={<span class="bubbly-input">{props.words}</span>}>
      {(found) => (
        <>
          <span>{found()[1]}</span> <span class="bubbly-input">{found()[2]}</span>
        </>
      )}
    </Show>
  )
}

/**
 * An event's ✕, at its row's right (epic `editor` T73):  a click asks, then removes the handler, its code with it;
 * an ⌥-click removes it at once (`Inspector.removeEvent()`).  One undo puts it back.
 */
function RemoveEventButton(props: { element: Element; row: EventRow }): JSX.Element {
  const label = () => appTexts.text("inspectorRemoveEvent", { event: props.row.words })
  return (
    <ui-button
      slot="actions"
      size="mini"
      appearance="link"
      icon="close"
      class={["InspectorActionButton", "InspectorRemoveEvent"]}
      title={label()}
      aria-label={label()}
      // in its row's title:  a click removes it, never folds the row
      onClick={(event: MouseEvent) => {
        event.stopPropagation()
        void Inspector.removeEvent(props.element, props.row, event.altKey ? "at once" : "after asking")
      }}
    />
  )
}

/** One of a thing's actions:  its signature as Spell writes it (`<ActionSignature>`), then its code, in the file. */
function ActionCode(props: { thing: object; action: InspectorAction }): JSX.Element {
  // read once, as it's drawn:  its editor follows its lines from then on
  const { place, isAdded } = untrack(() => ({
    place: Inspector.placeOfAction(props.thing, props.action),
    isAdded: Inspector.justAdded !== "" && sameWords(Inspector.justAdded, props.action.words)
  }))
  // once drawn:  a write while drawing is refused
  if (isAdded) queueMicrotask(() => Inspector.tookCursor())
  return (
    <ui-section class="InspectorEvent bubbly action" level="3">
      <span slot="label" class="InspectorEventWords">
        <ActionSignature thing={props.thing} action={props.action} />
      </span>
      <Show when={props.action.parameters.length === 0}>
        <ActionRunButton thing={props.thing} action={props.action} />
      </Show>
      <Show when={place}>{(found) => <WrittenCode place={found()} code="" focus={isAdded} />}</Show>
    </ui-section>
  )
}

/**
 * Code as written in the program:  the code editor on its lines of the file (`<CodeSlice>`, loaded with CodeMirror),
 * else -- its lines not found -- the text, to read.
 */
export function WrittenCode(props: { place: SlicePlace | undefined; code: string; focus?: boolean }): JSX.Element {
  return (
    <Show when={props.place} fallback={<pre class="InspectorCode">{props.code}</pre>}>
      {(place) => (
        <Loading fallback={<pre class="InspectorCode">{props.code}</pre>}>
          <LazyCodeMirror.CodeSlice
            file={place().file}
            from={place().from}
            to={place().to}
            column={place().column}
            endColumn={place().endColumn}
            focus={props.focus}
          />
        </Loading>
      )}
    </Show>
  )
}

/** `text`'s letters and digits alone, lower case:  `testCardSetup` and `test card setup` are the same. */
function letters(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
}

/****************
 * ### `<TypeEventsCard>`
 * A type's events and abilities, while All Cards edits it (epic `editor` P23;  Owen:  "Separate out events, actions and
 * tests in the sidebar for all cards"):  a card of its own, under what's selected, resized as the others are.
 * - Each as the Code card shows a part's (`<EventCode>`):  its words, then its code, the file's own lines.
 * - Every one its type declares, wherever it's written (`Inspector.eventsOfType()`):
 *   a type's members can be written in another file's `a card:`.
 ****************/
export function TypeEventsCard(props: { thing: object }): JSX.Element {
  const rows = createMemo((): EventRow[] => {
    void Inspector.justAdded
    return untrack(() => Inspector.eventsOfType(props.thing).map((row) => ({ ...row, key: row.words })))
  })
  return (
    <InspectorCard
      panel="events"
      class="InspectorTypeCard"
      label={appTexts.text("inspectorEvents")}
      bar={<span slot="title">{appTexts.text("inspectorEvents")}</span>}
    >
      <Show when={rows().length} fallback={<p class="InspectorTip">{appTexts.text("inspectorNone")}</p>}>
        <For each={rows()} keyed={(row) => `${row.kind}|${row.key}`}>
          {(row) => <TypeEventCode thing={props.thing} row={row()} />}
        </For>
      </Show>
    </InspectorCard>
  )
}

/** One of a type's events or abilities, as `<EventCode>` draws a part's:  its icon and words, then its code. */
function TypeEventCode(props: { thing: object; row: EventRow }): JSX.Element {
  // read once, as it's drawn:  its editor follows its lines from then on
  const place = untrack(() => Inspector.placeOfTypeEvent(props.thing, props.row))
  return (
    <section class={["InspectorEvent", props.row.kind]}>
      <h3>
        <ui-icon name={props.row.kind === "event" ? EVENT_ICON : ABILITY_ICON} />
        {props.row.words}
      </h3>
      <Show when={place || props.row.code}>
        <WrittenCode place={place} code={props.row.code} />
      </Show>
    </section>
  )
}

/****************
 * ### `<TypeActionsCard>`
 * A type's actions, while All Cards edits it:  each its signature (`<ActionSignature>`) and its code, as the Code
 * card shows a part's, on a card of its own.
 ****************/
export function TypeActionsCard(props: { thing: object }): JSX.Element {
  const actions = createMemo(() => {
    // read again as each run ends, as the Code card's are
    void editor.programRuns
    const core = runtimeCore()
    return core ? InspectorActions.of(props.thing, core, editor.programWords) : []
  })
  return (
    <InspectorCard
      panel="actions"
      class="InspectorTypeCard"
      label={appTexts.text("inspectorActions")}
      bar={<span slot="title">{appTexts.text("inspectorActions")}</span>}
    >
      <Show when={actions().length} fallback={<p class="InspectorTip">{appTexts.text("inspectorNone")}</p>}>
        <For each={actions()} keyed={(action) => action.name}>
          {(action) => <ActionCode thing={props.thing} action={action()} />}
        </For>
      </Show>
    </InspectorCard>
  )
}

/****************
 * ### `<TypeTestsCard>`
 * A type's tests (`<test "card setup">`), while All Cards edits it (Owen:  "tests should show up in the sidebar for
 * all cards"):  each its words and its code, the file's own lines (`Inspector.testsOf()`).
 * - The card's ▶ runs the program's tests, as `spell test` does, on a copy of the runtime of their own
 *   (`editor.runTests()`):  the running app keeps its game.
 * - Each test then shows how it went, its checks' messages its tooltip.
 ****************/
export function TypeTestsCard(props: { thing: object }): JSX.Element {
  const tests = createMemo(() => Inspector.testsOf(props.thing))
  const [results, setResults] = createSignal<TestResult[]>()
  const [isRunning, setRunning] = createSignal(false)
  const run = async () => {
    setRunning(true)
    try {
      const ran = await editor.runTests()
      setResults(ran?.results)
      if (ran?.problem) editor.showError(ran.problem)
    } finally {
      setRunning(false)
    }
  }
  // a result is named for its function, `testCardSetup`:  the test's compiled name (`test_card_setup`), in any language;
  // else its words, `card setup`, with `test` (a plain-Spell head, `to test card setup`, has its own `test`)
  const resultOf = (test: { words: string; output?: string }) =>
    results()?.find(
      (result) =>
        (!!test.output && !!result.method && letters(result.method) === letters(test.output)) ||
        [result.method, result.name].some((name) => name && letters(name) === letters(`test ${test.words}`))
    )
  return (
    <InspectorCard
      panel="tests"
      class="InspectorTypeCard"
      label={appTexts.text("inspectorTests")}
      bar={<span slot="title">{appTexts.text("inspectorTests")}</span>}
      actions={
        <Show when={tests().length}>
          <ui-icon
            slot="right"
            name={isRunning() ? "spinner" : "play"}
            link=""
            class="InspectorRunTests"
            label={appTexts.text("inspectorRunTests")}
            title={appTexts.text("inspectorRunTests")}
            onClick={() => void run()}
          />
        </Show>
      }
    >
      <Show when={tests().length} fallback={<p class="InspectorTip">{appTexts.text("inspectorTestsNone")}</p>}>
        <For each={tests()} keyed={(test) => test.words}>
          {(test) => {
            const result = () => resultOf(test())
            return (
              <section class="InspectorEvent test">
                <h3
                  title={
                    result()
                      ?.checks.filter((check) => !check.passed)
                      .map((check) => check.message)
                      .join("\n") || undefined
                  }
                >
                  <ui-icon
                    name={!result() ? "flask" : result()!.passed ? "check circle" : "times circle"}
                    class={["InspectorTestResult", { passed: result()?.passed, failed: result() && !result()!.passed }]}
                    label={
                      result()
                        ? appTexts.text(result()!.passed ? "inspectorTestPassed" : "inspectorTestFailed")
                        : undefined
                    }
                  />
                  {test().words}
                </h3>
                <WrittenCode place={test().place} code="" />
              </section>
            )
          }}
        </For>
      </Show>
    </InspectorCard>
  )
}

/** An event's icon, in the Code card:  a bolt. */
const EVENT_ICON = "bolt"
/** An ability's icon, in the Code card:  a hand. */
const ABILITY_ICON = "hand paper outline"

/**
 * An action's header:  its signature as Spell writes it, `to put (a card) on (a pile)`, each thing it takes a badge
 * of its type (Owen:  "where `a card` is in a badge to show it is a type").
 * - One that takes nothing else (`to play (a card)`) has a run button, for the thing selected:
 *   at its row's far right (`<ActionRunButton>`, in its section's `actions`;  epic `editor` I116), not here.
 * - One that needs another thing gets no button and no field:  it can't be run from here
 *   (Owen:  "shouldn't be a select here because you can't actually execute it").
 * - One whose words are its name alone (`to cheat`):  a click on its name renames it (`<ActionName>`, I111).
 * - Its words are the program's, in its language:  `to` is `para` in a Spanish one.
 */
function ActionSignature(props: { thing: object; action: InspectorAction }): JSX.Element {
  const ownType = () => InspectorActions.typeWordsOf(props.thing)[0] ?? ""
  const pieces = () => signaturePieces(props.action, ownType())
  // its words its name alone:  a click renames it
  const isRenamable = () => props.action.parameters.length === 0 && pieces().every((piece) => !piece.isType)
  return (
    <span class="InspectorActionSignature">
      <span>{toWordOf(editor.project?.wordsLanguages?.[0])}</span>{" "}
      <Show
        when={isRenamable()}
        fallback={
          // what was typed, one white pill as the code pane draws it (T98):  each blank underlined, its kind bold
          <span class="bubbly-input">
            {/* by position:  a new signature's pieces are new objects, the same words */}
            <For each={pieces()} keyed={false}>
              {(piece) => (
                <>
                  <Show when={piece().isType} fallback={<span>{piece().text}</span>}>
                    <TypeBlank text={piece().text} />
                  </Show>{" "}
                </>
              )}
            </For>
          </span>
        }
      >
        <ActionName thing={props.thing} action={props.action} />
      </Show>
    </span>
  )
}

/**
 * One of a signature's blanks, `a card`:  underlined, its kind bold, as the code pane draws a blank (`.bubbly-underline`,
 * `.bubbly-reference`;  epic `editor` T98).
 */
function TypeBlank(props: { text: string }): JSX.Element {
  const split = () => /^(an?|the)\s+(.+)$/i.exec(props.text)
  return (
    <span class="InspectorActionType bubbly-underline">
      <Show when={split()} fallback={<span class="bubbly-reference">{props.text}</span>}>
        {(found) => (
          <>
            {found()[1]} <span class="bubbly-reference">{found()[2]}</span>
          </>
        )}
      </Show>
    </span>
  )
}

/**
 * An action's name, which a click renames (epic `editor` I111;  Owen:  "I should be able to rename the function (and
 * refactor its callers) by clicking on the name"):  a field holding it, which renames it everywhere it's named
 * (`Inspector.renameAction()`) when it's left -- Enter, Tab or a click away.
 * - A click away is any press outside the field, as Enter (I234):
 *   even one on a spot that keeps the focus where it is, so the field never stays open behind it.
 *   - Unchanged, it just closes;  a press on its own Restore link restores.
 * - Esc leaves it as it was.
 * - Renamed:  the new name shows at once, a spinner right after it, until the program's compiled again and the row
 *   drawn from it (I168);  never the old name in between.
 * - A name refused (empty, another member's, not words) keeps the field open, saying why under it:
 *   nothing is renamed.
 *   - Under that, `Restore "cheat"`:  its link puts the old name back and closes the field, as Esc does (I139).
 * - Only an action of the program's own that takes nothing:  its words are its name alone.
 * - Its clicks never fold its row.
 */
function ActionName(props: { thing: object; action: InspectorAction }): JSX.Element {
  const [isEditing, setEditing] = createSignal(false)
  const [refusal, setRefusal] = createSignal<string>()
  // the new name, shown while the rename's compile is on its way:  the row is drawn again from the program after it
  const [renamedTo, setRenamedTo] = createSignal<string>()
  // the words the field starts with:  set once per edit, so nothing redraws over what's typed
  let wordsAtStart = ""
  // a rename on its way, or a cancel:  the field's going, and its `focusout` must do nothing more
  let isLeaving = false
  const title = () => appTexts.text("inspectorActionRename", { action: props.action.words })
  const start = () => {
    wordsAtStart = props.action.words
    isLeaving = false
    setRefusal(undefined)
    setEditing(true)
  }
  const cancel = () => {
    isLeaving = true
    setRefusal(undefined)
    setEditing(false)
  }
  // a Tab on its way out of the field:  set by its key, read by the `focusout` it causes
  let isTabbing = false
  // the field while it shows, and what's around it (its message, the Restore link)
  let field: HTMLElement | undefined
  let fieldAndMessage: HTMLElement | undefined
  // a press anywhere outside the field leaves it (I234):
  // not every press moves the focus (one the page keeps from it), so its `focusout` alone isn't enough
  createEffect(isEditing, (editing) => {
    if (!editing) return
    const pressedElsewhere = (event: PointerEvent) => {
      if (fieldAndMessage && !event.composedPath().includes(fieldAndMessage) && field) void rename(field, "leaving")
    }
    document.addEventListener("pointerdown", pressedElsewhere, { capture: true })
    return () => document.removeEventListener("pointerdown", pressedElsewhere, { capture: true })
  })
  // `by`, when the name's refused:
  // - Enter keeps the focus in the field
  // - Tab brings it back, unless it went to the Restore link:  never the row's run button, ringed (I139)
  // - a click away lets the focus go where it went
  const rename = async (field: HTMLElement & { value?: string }, by: "enter" | "tab" | "leaving") => {
    if (isLeaving) return
    const words = `${field.value ?? ""}`
    if (words.trim().replace(/\s+/g, " ") === wordsAtStart) return cancel()
    isLeaving = true
    try {
      const renamed = await Inspector.renameAction(props.thing, props.action, words)
      setRefusal(undefined)
      if (renamed) setRenamedTo(words.trim().replace(/\s+/g, " "))
      setEditing(false)
      // once compiled, the row is the renamed action's own:  this one's gone, unless the program didn't take it
      await renamed?.compiled
      setRenamedTo(undefined)
    } catch (error) {
      // refused:  the field stays, saying why
      isLeaving = false
      setRefusal((error as Error).message)
      if (by === "enter" || by === "tab") focusField(field)
    }
  }
  return (
    <Show
      when={isEditing()}
      fallback={
        <>
          <span
            // what was typed, a white pill on its band, as the code pane draws a name (T98)
            class="InspectorActionName bubbly-input bubbly-name"
            title={title()}
            onClick={(event: MouseEvent) => {
              event.stopPropagation()
              if (!renamedTo()) start()
            }}
          >
            {renamedTo() ?? props.action.words}
          </span>
          <Show when={renamedTo()}>
            <ui-loader visible="" inline="" size="mini" class="InspectorActionNameSpinner" />
          </Show>
        </>
      }
    >
      <span
        class="InspectorActionNameEdit"
        ref={(span: HTMLElement) => (fieldAndMessage = span)}
        onClick={(event: MouseEvent) => event.stopPropagation()}
      >
        <ui-input
          size="small"
          class="InspectorActionNameField"
          state={refusal() ? "error" : undefined}
          value={wordsAtStart}
          aria-label={title()}
          aria-invalid={refusal() ? "true" : undefined}
          autofocus=""
          // its words chosen, to type over:  once it has drawn its input
          ref={(input: HTMLElement) => {
            field = input
            requestAnimationFrame(() => focusField(input))
          }}
          onInput={() => setRefusal(undefined)}
          onKeyDown={(event: KeyboardEvent) => {
            // the row's own keys never see them:  Space and Enter would fold it
            event.stopPropagation()
            isTabbing = event.key === "Tab"
            if (event.key === "Enter") void rename(event.currentTarget as HTMLElement, "enter")
            else if (event.key === "Escape") cancel()
          }}
          // a Space let go in it would press the row's fold button around it, folding the row
          onKeyUp={(event: KeyboardEvent) => {
            event.stopPropagation()
            if (event.key === " ") event.preventDefault()
          }}
          onFocusOut={(event: FocusEvent) => {
            // a Tab to the Restore link leaves it there
            const toRestore = (event.relatedTarget as Element | null)?.matches(".InspectorActionNameRestoreLink")
            const by = isTabbing && !toRestore ? "tab" : "leaving"
            isTabbing = false
            void rename(event.currentTarget as HTMLElement, by)
          }}
        />
        <Show when={refusal()}>
          {(message) => (
            <span class="InspectorActionNameError" role="alert">
              {message()}
              <RestoreName oldName={wordsAtStart} onRestore={cancel} />
            </span>
          )}
        </Show>
      </span>
    </Show>
  )
}

/** Where `renameActionRestore`'s link goes in its words:  a mark no language's words hold. */
const RESTORE_LINK = "\u0000"

/**
 * The line under a refused name, `Restore "cheat"`:  its link, `Restore`, puts the old name back (epic `editor` I139).
 * - A link as the drafted tab's tip draws its "Discard changes":  a tertiary button.
 * - A press never takes the focus from the field:  so the field isn't left, and the refused name not tried again.
 * - A press keeps the pointer (`setPointerCapture()`), so its click is the link's wherever it's let go:
 *   the link is 12px tall, and a press let go a few pixels off it clicked the line around it, doing nothing (I139).
 */
function RestoreName(props: { oldName: string; onRestore: () => void }): JSX.Element {
  // the words around the link, as each language orders them
  const pieces = () => appTexts.text("renameActionRestore", { restore: RESTORE_LINK, oldName: props.oldName })
  const before = () => pieces().split(RESTORE_LINK)[0]
  const after = () => pieces().split(RESTORE_LINK)[1] ?? ""
  return (
    <span class="InspectorActionNameRestore">
      {before()}
      <ui-button
        appearance="tertiary"
        color="primary"
        class="InspectorActionNameRestoreLink"
        title={appTexts.text("renameActionRestoreTip", { oldName: props.oldName })}
        // the link's own, its release too:  a press let go a few pixels off a link this small clicked nothing
        onPointerDown={(event: PointerEvent) => (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)}
        onMouseDown={(event: MouseEvent) => event.preventDefault()}
        onClick={(event: MouseEvent) => {
          event.stopPropagation()
          props.onRestore()
        }}
        onKeyDown={(event: KeyboardEvent) => event.stopPropagation()}
      >
        {appTexts.text("renameActionRestoreLink")}
      </ui-button>
      {after()}
    </span>
  )
}

/** Focus `field`, a `<ui-input>`, its words chosen to type over. */
function focusField(field: HTMLElement): void {
  field.focus()
  field.shadowRoot?.querySelector("input")?.select()
}

/**
 * An action that takes nothing else's run button, for the thing selected:  a circled ▶ at the far right of its row
 * (its section's `actions`;  epic `editor` I116), its words right after the row's chevron.
 */
function ActionRunButton(props: { thing: object; action: InspectorAction }): JSX.Element {
  const [isRunning, setRunning] = createSignal(false)
  const isEnabled = () => runtimeCore()?.isActionEnabled(props.thing, props.action.name) ?? false
  const why = () => {
    if (isEnabled()) return appTexts.text("inspectorActionRun", { action: props.action.words })
    const sources = editor.project?.spellFiles.map((file) => file.contents ?? "") ?? []
    const condition = enabledWhenInSource(props.action.words, sources)
    if (!condition) return appTexts.text("inspectorActionNotNow")
    const key = condition.when === "disabled" ? "inspectorActionNotWhen" : "inspectorActionOnlyWhen"
    return appTexts.text(key, { condition: condition.words })
  }
  const press = () => {
    const core = runtimeCore()
    if (!core) return
    const waiting = InspectorActions.run(core, props.thing, props.action, [])
    if (!waiting) return
    setRunning(true)
    void waiting.finally(() => setRunning(false))
  }
  return (
    <ui-button
      slot="actions"
      size="mini"
      appearance="link"
      icon={ACTION_ICON}
      class="InspectorActionButton"
      title={why()}
      aria-label={why()}
      disabled={!isEnabled() || isRunning() ? "" : undefined}
      loading={isRunning() ? "" : undefined}
      // in its row's title:  a click runs it, never folds the row
      onClick={(event: MouseEvent) => {
        event.stopPropagation()
        press()
      }}
    />
  )
}

/**
 * An action's words as its signature's pieces:  `put it on a pile`, its own type `card` =>
 * `put`, [`a card`], `on`, [`a pile`], the bracketed ones types.
 */
function signaturePieces(action: InspectorAction, ownType: string): { text: string; isType: boolean }[] {
  const typeWords = action.parameters.map((parameter) => parameter.words).filter((words) => !!words)
  const pattern = new RegExp(
    `\\b(it|${typeWords.map((words) => escapeForRegExp(words).replace(/\s+/g, "\\s+")).join("|") || "(?!)"})\\b`,
    "gi"
  )
  const pieces: { text: string; isType: boolean }[] = []
  let at = 0
  for (const found of action.words.matchAll(pattern)) {
    const before = action.words.slice(at, found.index).trim()
    if (before) pieces.push({ text: before, isType: false })
    const isIt = found[0].toLowerCase() === "it"
    pieces.push({ text: isIt ? withArticle(ownType) : found[0], isType: true })
    at = found.index + found[0].length
  }
  const rest = action.words.slice(at).trim()
  if (rest) pieces.push({ text: rest, isType: false })
  return pieces
}

/** The word an action's signature starts with, in the program's language:  `to`, `para`. */
function toWordOf(lang: string | undefined): string {
  return ACTION_TO_WORDS[lang ?? "en"] ?? ACTION_TO_WORDS.en!
}

/** An action's first word, by the program's language. */
const ACTION_TO_WORDS: Record<string, string> = { en: "to", es: "para" }

/** An event's name for people:  `mousedown` => `mouse down`;  one with no text of its own, as it is. */
function eventText(event: string): string {
  return (DEFAULT_EVENTS as readonly string[]).includes(event) ? appTexts.text(`event.${event}` as AppTextKey) : event
}

/** The events "+" offers, for now:  the DOM's everyday ones, each named in the texts (`event.<name>`). */
const DEFAULT_EVENTS = [
  "click",
  "dblclick",
  "mousedown",
  "mouseup",
  "mouseenter",
  "mouseleave",
  "focus",
  "blur",
  "keydown",
  "keyup"
] as const

// A change here reloads the page, as one to `Inspector` does:  the two import each other (epic `editor` I236)
import.meta.hot?.accept(() => location.reload())
