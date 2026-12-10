import { isServer, type JSX } from "@solidjs/web"

import { E } from "spell/ui/core"
import { chipGridVocabulary } from "./UIChipGrid.en"

import chipGridCSS from "./UIChipGrid.css?inline"

/****************
 * ### `DOMChipGridElement`
 * The `<ui-chip-grid>` in the page:  its script API, over its component (`UIChipGrid`).
 * - Only methods:  `<ui-root>` defines the tag before its family loads.
 ****************/
export class DOMChipGridElement extends E.DOMElement<UIChipGrid> {
  /**
   * Measure again now (next frame):  for a page that changes chips deep inside rows' own shadow DOM, which the grid
   * can't watch.
   */
  measure(): void {
    this.component?.measure()
  }
}

/****************
 * ### `UIChipGrid`
 * The component behind `<ui-chip-grid>`:  lines up the parts of the chips inside it in even columns, down every row.
 * - No box of its own (`display: contents`):  the rows stay in the page's own grid or list.
 * - `parts` names the parts to line up, by their `part` names, in the chips' own order:  the first is column 1.
 * - It measures each column's texts in the real font of a drawn part of that name (`E.TextMeasure`), and sets the
 *   widest, rounded up, as `--ui-chip-grid-col-<n>` on itself (a `:host` rule in its shadow root's `<style>`), which
 *   every chip inside inherits, however many shadow roots deep, and reads as its part's width.
 *   - The texts:  `texts` when it's set (a list drawn in batches gives every row's);  else every drawn part's, each of
 *     its lines (child elements) on its own, or the text slotted into it.
 *   - Parts are found through open shadow roots (Spell's always are).
 * - Groups:  `texts` by group (`{ left: { device, port }, right: ... }`), or chips inside an element with
 *   `chip-group="<group>"`, get widths of their own:  `--ui-chip-grid-<group>-col-<n>` on the grid, and
 *   `--ui-chip-grid-col-<n>` set on each `chip-group` element, so the chips inside it read the plain names.
 * - `max`:  caps, `--ui-chip-grid-col-<n>-max`, which the chips read as their part's `max-width`.
 * - `narrow`:  `--ui-chip-grid-col-<n>-display: none` while the nearest box around the grid is under a width.
 * - When:  as it's drawn;  when `parts`, `texts` or `max` change;  when its light DOM changes;  when a web font
 *   arrives;  and on `measure()`.  Its last answer is kept by fonts and texts, so measuring again costs nothing when
 *   neither changed.
 * - A server render has no canvas:  nothing is set, and each chip is as wide as its text until the page runs.
 ****************/
export class UIChipGrid extends E.UIComponent<ChipGridVocabulary> {
  @E.proto static vocabulary = chipGridVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { "chip-grid": chipGridCSS },
    DOMElement: DOMChipGridElement as unknown as typeof E.DOMElement,
    delegatesFocus: false
  } satisfies Partial<E.ElementSetup>

  /** Bumped by each reason to measure again:  its light DOM changed, a font arrived, `measure()`. */
  @E.state accessor measureVersion = 0

  /** The `:host` rule setting the columns' variables:  its shadow root's `<style>`. */
  @E.state accessor columnsCSS = ""

  /** The columns hidden by `narrow` now, by number. */
  @E.state accessor hiddenColumns: readonly number[] = []

  /** What was measured last, and its answer:  the fonts and texts, as one key. */
  private measured?: { key: string; widths: ColumnWidths }

  /** The `chip-group` elements given widths last, with the variables set on each. */
  private grouped = new Map<HTMLElement, string[]>()

  ////////////////
  // ## Settings, read
  ////////////////

  /** `parts`, as a list:  column n is the nth. */
  get columnNames(): string[] {
    return (this.parts ?? "").split(/\s+/).filter(Boolean)
  }

  /** `max`, by column number:  each a CSS length. */
  get caps(): Map<number, string> {
    return this.byColumn(this.max)
  }

  /** `narrow`, by column number:  hide it under that many px. */
  get narrowWidths(): Map<number, number> {
    const widths = new Map<number, number>()
    for (const [column, length] of this.byColumn(this.narrow)) {
      const px = parseFloat(length)
      if (Number.isFinite(px)) widths.set(column, px)
    }
    return widths
  }

  /** A `"<part> <length>, ..."` list, by column number;  a part not in `parts` is left out. */
  private byColumn(list: string | undefined): Map<number, string> {
    const names = this.columnNames
    const byColumn = new Map<number, string>()
    for (const entry of (list ?? "").split(",")) {
      const [name, length] = entry.trim().split(/\s+/)
      const index = names.indexOf(name)
      if (index >= 0 && length) byColumn.set(index + 1, length)
    }
    return byColumn
  }

  ////////////////
  // ## Rendering
  ////////////////

  render(): JSX.Element {
    return (
      <>
        <style>{this.columnsCSS}</style>
        <slot />
      </>
    )
  }

  /** Measure again next frame. */
  @E.untracked
  measure() {
    this.measureVersion++
  }

  /** Its light DOM changed:  rows came or went. */
  @E.watches({ childList: true, subtree: true, characterData: true })
  protected onContentChanged() {
    this.measureVersion++
  }

  /** While it's in the page:  measures again when a web font arrives. */
  @E.whileConnected
  protected watchFonts() {
    const remeasure = () => this.measureVersion++
    document.fonts?.addEventListener("loadingdone", remeasure)
    return () => document.fonts?.removeEventListener("loadingdone", remeasure)
  }

  /** Measure, the frame after anything it reads changes (its rows drawn by then). */
  @E.onChange("isReady", "isConnected", "parts", "texts", "max", "hiddenColumns", "measureVersion")
  protected onMeasureChanged(isReady: boolean, isConnected: boolean) {
    if (!isReady || !isConnected || isServer) return undefined
    return E.beforeNextPaint(() => this.measureNow())
  }

  /** While `narrow` says to hide a column:  follow the width of the nearest box around the grid. */
  @E.onChange("isConnected", "narrow", "parts")
  protected onNarrowChanged(isConnected: boolean) {
    const widths = this.narrowWidths
    if (!isConnected || isServer || !widths.size) {
      if (this.hiddenColumns.length) this.hiddenColumns = []
      return undefined
    }
    const room = UIChipGrid.boxAround(this.domElement)
    if (!room) return undefined
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      const hidden = [...widths].filter(([, px]) => width < px).map(([column]) => column)
      if (!E.isSameList(hidden, this.hiddenColumns)) this.hiddenColumns = hidden
    })
    observer.observe(room)
    return () => observer.disconnect()
  }

  ////////////////
  // ## Measuring
  ////////////////

  /** Measure every column (by group), and set the variables. */
  @E.untracked
  private measureNow() {
    const names = this.columnNames
    const found = names.length ? this.drawnParts(names) : { parts: [], groups: new Map() }
    const widths = this.widthsOf(names, found.parts)
    this.columnsCSS = this.cssFor(names.length, widths)
    this.setGroupWidths(found.groups, widths)
  }

  /**
   * Each column's widths, by group (`""`:  no group);  kept while the fonts and texts are the same.
   * - The font:  the first drawn part of the column's name.  None drawn:  the column isn't measured yet.
   */
  private widthsOf(names: string[], parts: DrawnPart[]): ColumnWidths {
    const fonts = names.map((name) => {
      const sample = parts.find((part) => part.name === name)
      return sample ? E.TextMeasure.fontOf(sample.element) : undefined
    })
    const texts = this.textsOf(names, parts)
    const key = JSON.stringify([fonts, [...texts]])
    if (this.measured?.key === key) return this.measured.widths
    const widths: ColumnWidths = new Map()
    for (const [group, columns] of texts) {
      widths.set(
        group,
        columns.map((list, index) => (fonts[index] ? E.TextMeasure.widest(list, fonts[index]) : undefined))
      )
    }
    this.measured = { key, widths }
    return widths
  }

  /** The texts to measure, by group, then column:  `texts`, else the drawn parts'. */
  private textsOf(names: string[], parts: DrawnPart[]): Map<string, string[][]> {
    const given = this.texts as ChipGridTexts | undefined
    const byGroup = new Map<string, string[][]>()
    const columnsOf = (group: string) => {
      let columns = byGroup.get(group)
      if (!columns) byGroup.set(group, (columns = names.map(() => [])))
      return columns
    }
    if (given && typeof given === "object") {
      for (const [key, value] of Object.entries(given)) {
        if (Array.isArray(value)) {
          const index = names.indexOf(key)
          if (index >= 0) columnsOf("")[index].push(...value.map(String))
        } else if (value && typeof value === "object") {
          for (const [name, list] of Object.entries(value)) {
            const index = names.indexOf(name)
            if (index >= 0 && Array.isArray(list)) columnsOf(key)[index].push(...list.map(String))
          }
        }
      }
      return byGroup
    }
    for (const part of parts) columnsOf(part.group)[names.indexOf(part.name)].push(...UIChipGrid.linesOf(part.element))
    return byGroup
  }

  /** The `:host` rule:  each column's width (by group), cap and display. */
  private cssFor(count: number, widths: ColumnWidths): string {
    const declarations: string[] = []
    for (const [group, columns] of widths) {
      const prefix = group ? `${VARIABLE}-${group}` : VARIABLE
      columns.forEach((width, index) => {
        if (width !== undefined) declarations.push(`${prefix}-col-${index + 1}: ${width}px;`)
      })
    }
    for (const [column, length] of this.caps) declarations.push(`${VARIABLE}-col-${column}-max: ${length};`)
    for (const column of this.hiddenColumns) {
      if (column <= count) declarations.push(`${VARIABLE}-col-${column}-display: none;`)
    }
    return declarations.length ? `:host { ${declarations.join(" ")} }` : ""
  }

  /**
   * Set each `chip-group` element's own `--ui-chip-grid-col-<n>`, its group's widths;  take them off the ones that
   * have gone or have none now.
   */
  private setGroupWidths(groups: Map<HTMLElement, string>, widths: ColumnWidths) {
    const before = this.grouped
    this.grouped = new Map()
    for (const [element, group] of groups) {
      const set: string[] = []
      widths.get(group)?.forEach((width, index) => {
        if (width === undefined) return
        const name = `${VARIABLE}-col-${index + 1}`
        element.style.setProperty(name, `${width}px`)
        set.push(name)
      })
      for (const name of before.get(element) ?? []) if (!set.includes(name)) element.style.removeProperty(name)
      before.delete(element)
      if (set.length) this.grouped.set(element, set)
    }
    for (const [element, names] of before) for (const name of names) element.style.removeProperty(name)
  }

  /**
   * Every drawn part of `names` inside the grid, with its group, and every `chip-group` element:  through the light
   * DOM and every open shadow root below it (never the grid's own).
   */
  private drawnParts(names: string[]): { parts: DrawnPart[]; groups: Map<HTMLElement, string> } {
    const parts: DrawnPart[] = []
    const groups = new Map<HTMLElement, string>()
    const visit = (element: Element, group: string) => {
      const own = element.getAttribute(GROUP_ATTRIBUTE)
      if (own && element instanceof HTMLElement) groups.set(element, (group = own))
      if (element.part?.length) {
        const name = names.find((each) => element.part.contains(each))
        if (name) parts.push({ element, name, group })
      }
      if (element.shadowRoot && element !== this.domElement) {
        for (const child of element.shadowRoot.children) visit(child, group)
      }
      for (const child of element.children) visit(child, group)
    }
    for (const child of this.domElement.children) visit(child, "")
    return { parts, groups }
  }

  /**
   * A part's texts:  the text slotted into it;  each of its lines, when it draws them as child elements and no text
   * of its own;  else its text.  Spaces run together, as drawn.
   * - STATIC:  reads only `part`.
   */
  private static linesOf(part: Element): string[] {
    const tidy = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim()
    const slot = part.localName === "slot" ? (part as HTMLSlotElement) : part.querySelector("slot")
    if (slot)
      return [
        tidy(
          slot
            .assignedNodes({ flatten: true })
            .map((node) => node.textContent)
            .join("")
        )
      ]
    const ownText = [...part.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && tidy(node.textContent))
    if (part.children.length > 1 && !ownText) return [...part.children].map((child) => tidy(child.textContent))
    return [tidy(part.textContent)]
  }

  /**
   * The nearest element around `element` with a box of its own (not `display: contents`):  what `narrow` measures.
   * - STATIC:  reads only the page.
   */
  private static boxAround(element: Element): Element | undefined {
    for (let current = E.flatParentFor(element); current; current = E.flatParentFor(current)) {
      if (getComputedStyle(current).display !== "contents") return current
    }
    return undefined
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UIChipGrid extends E.AttributeValues<ChipGridVocabulary> {}

/** `texts`:  by part, or by group, then part. */
export type ChipGridTexts = Record<string, string[]> | Record<string, Record<string, string[]>>

/** A part found drawn:  its element, its name in `parts`, and its group (`""`:  none). */
type DrawnPart = { element: Element; name: string; group: string }

/** Each group's widths (`""`:  no group), a width per column, in px;  `undefined` for one not measured. */
type ColumnWidths = Map<string, (number | undefined)[]>

/** The vocabulary type, for brevity. */
type ChipGridVocabulary = typeof chipGridVocabulary

/** The start of every variable it sets. */
const VARIABLE = "--ui-chip-grid"

/** The attribute that puts the chips inside an element in a group of their own. */
const GROUP_ATTRIBUTE = "chip-group"
