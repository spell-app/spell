/**
 * ### `Clips`
 * Finds borders, focus rings and box-shadow rings that a box round them cuts off:  a page's modal border, a table's
 * border, a search box's focus ring, cut by an ancestor's `overflow` (Owen, 2026-12-10:  "border getting cut off.
 * This is happening a lot ... add a standing check").
 * - An element counts when it draws a visible border, an outline or a box-shadow ring (its spread);  what it paints is
 *   its border box plus those.
 * - A box clips it when it has overflow other than visible (or `contain: paint`):  its padding box, less scrollbars,
 *   cuts what's past it.  Fixed and absolute boxes escape the boxes that aren't their containing blocks;  the top
 *   layer (a modal dialog, a popover) escapes them all.
 * - In a box that scrolls, what's past the edge but can be scrolled to isn't cut:  what's past the scrolled content's
 *   own edge is (above its start, or a ring past its end).  An element wholly out of a box (scrolled away, folded)
 *   isn't cut either.
 * - States (`scanPage()`, unless `states: false`):  each input, button, tab and link in view is focused (as from the
 *   keyboard, so `:focus-visible` rings show) and hovered in turn, and checked again:  a ring that only shows on focus
 *   or hover is cut the same way.
 * - Every element walked, through open shadow roots and slots, in every frame `scanPage()` is given.
 * - A cut is 0.5px or more (`MIN_PX`).
 * - Its users:  `epic pages clips` (`check-clips.js`, `ClipCheck.js`), the page checker (`check-spell.js`) and the
 *   designer's shots (`designer-shots.js`), at rest;  a project's own page check (its page list, its loader) through
 *   `ClipCheck.run()`.
 * - Its position:  imports nothing, so plain `node` and a browser test both load it;  the scans (`findCuts()`,
 *   `markFocusable()`) run in any page as they are, everything they need inside them.
 */
export class Clips {
  /** The least cut that counts, in CSS px. */
  static MIN_PX = 0.5

  /**
   * Every cut decoration in THIS document (a component test's page), as `{ path, by, cut }`.
   * - `focusOnly`:  only elements in or round the one marked `data-clip-check-focus` (a focus or hover state)
   */
  static scan(focusOnly = false) {
    return findCuts(focusOnly)
  }

  /**
   * Every cut in a Playwright `page`, as `{ state, path, by, cut }`, each once (its first state):  at rest, then (with
   * `states`) as each control in view is focused and hovered.
   * - `frames`:  the frames to look in;  default every frame from a server or a file (`frames()`:  an app drawn in an
   *   iframe, the editor's run page, as well as the page's own)
   * - `max`:  the most controls swept per frame (200)
   * - throws when the page closes under it
   */
  static async scanPage(page, { states = true, frames = Clips.frames(page), max = 200 } = {}) {
    const found = new Map()
    const note = (state, cuts) => {
      for (const cut of cuts) {
        const key = `${cut.path}|${Clips.format(cut)}`
        if (!found.has(key)) found.set(key, { state, ...cut })
      }
    }
    for (const frame of frames) note("at rest", await frame.evaluate(FIND_CUTS(false)))
    if (!states) return [...found.values()]
    for (const frame of frames) {
      const { count } = await frame.evaluate(MARK_FOCUSABLE(-1))
      // as from the keyboard, so :focus-visible rings show
      await page.keyboard.press("Shift")
      for (let index = 0; index < Math.min(count, max); index++) {
        const mark = await frame.evaluate(MARK_FOCUSABLE(index)).catch((error) => {
          if (Clips.closed(error)) throw error
          return null
        })
        if (!mark?.label) continue
        await frame.evaluate(FOCUS_MARKED).catch(() => {})
        note(`focus ${mark.label}`, await frame.evaluate(FIND_CUTS(true)).catch(() => []))
        const box = await frame
          .frameElement()
          .then((element) => element.boundingBox())
          .catch(() => null)
        await page.mouse.move((box?.x ?? 0) + mark.x, (box?.y ?? 0) + mark.y)
        await page.waitForTimeout(60)
        note(`hover ${mark.label}`, await frame.evaluate(FIND_CUTS(true)).catch(() => []))
        await frame.evaluate(() => document.activeElement?.blur?.()).catch(() => {})
      }
      await page.mouse.move(0, 0)
    }
    return [...found.values()]
  }

  /** The frames an app draws in:  every frame from a server or a file, the page's own and its iframes (not `about:blank`). */
  static frames(page) {
    return page.frames().filter((frame) => /^(https?|file):/.test(frame.url()))
  }

  /** A cut's sides:  `bottom 2px, right 2px`. */
  static format(cut) {
    return Object.entries(cut.cut)
      .map(([side, value]) => `${side} ${value}px`)
      .join(", ")
  }

  /** What to say for each cut:  `at rest:  div.card > input, cut bottom 2px by main > div.scroll`. */
  static report(cuts) {
    return cuts.map((cut) => `${cut.state}:  ${cut.path}${cut.by ? `, cut ${Clips.format(cut)} by ${cut.by}` : ""}`)
  }

  /** Whether `error` is the page or browser closing under a check (a crash, a navigation), worth one more try. */
  static closed(error) {
    return /closed|crash|disconnected|Target page/i.test(error?.message ?? "")
  }
}

/**
 * The scans as scripts for a page:  sent as text, with a stand-in for `__name` (`tsx` and Vite may wrap their inner
 * functions in it, a helper only their compiled file has), as `Alignment.scanPage()` sends its scan.
 */
const asScript = (fn, arg) =>
  `(() => { var __name = globalThis.__name ?? ((fn) => fn);  return (${fn.toString()})(${JSON.stringify(arg)}) })()`
const FIND_CUTS = (focusOnly) => asScript(findCuts, focusOnly)
const MARK_FOCUSABLE = (index) => asScript(markFocusable, index)
const FOCUS_MARKED = asScript(() => {
  function* deep(root) {
    for (const el of root.querySelectorAll("*")) {
      yield el
      if (el.shadowRoot) yield* deep(el.shadowRoot)
    }
  }
  ;[...deep(document)].find((el) => el.hasAttribute("data-clip-check-focus"))?.focus({ focusVisible: true })
}, null)

/**
 * Runs in the page:  every cut decoration in this document, as `{ path, by, cut: { top, right, bottom, left } }`.
 * - `scope`:  only elements in or round the one marked `data-clip-check-focus` (a focus or hover state)
 * - SELF-CONTAINED:  sent to a page as its text, so it uses nothing from outside its own body (`MIN` is `MIN_PX`)
 */
export function findCuts(scope) {
  const MIN = 0.5
  const transparent = (color) => color === "transparent" || /[,/]\s*0%?\s*\)$/.test(color)
  const px = (value) => parseFloat(value) || 0
  /** The composed parent:  through slots and shadow roots, as boxes nest on screen. */
  const parentOf = (el) =>
    el.assignedSlot ?? el.parentElement ?? (el.parentNode instanceof ShadowRoot ? el.parentNode.host : null)

  function* deep(root) {
    for (const el of root.querySelectorAll("*")) {
      yield el
      if (el.shadowRoot) yield* deep(el.shadowRoot)
    }
  }

  /**
   * What an element draws on each side of its border box:  how far past it it paints (an outline, a ring), or 0 for a
   * border alone, or -1 where it draws nothing;  null when it draws nothing on any side.  A side that draws nothing
   * can be cut unseen (a column's right-hand rule, an inch short at the bottom).
   */
  function decoration(style) {
    const out = { top: -1, right: -1, bottom: -1, left: -1 }
    for (const side in out) {
      const width = px(style[`border-${side}-width`])
      if (
        width > 0 &&
        !/none|hidden/.test(style[`border-${side}-style`]) &&
        !transparent(style[`border-${side}-color`])
      )
        out[side] = 0
    }
    const outline = px(style.outlineWidth)
    if (outline > 0 && !/none/.test(style.outlineStyle) && !transparent(style.outlineColor)) {
      const reach = outline + px(style.outlineOffset)
      for (const side in out) out[side] = Math.max(out[side], reach, 0)
    }
    if (style.boxShadow && style.boxShadow !== "none") {
      for (const shadow of style.boxShadow.split(/,(?![^(]*\))/)) {
        if (/inset/.test(shadow)) continue
        const color =
          shadow.match(/(?:rgba?|oklch|oklab|lab|lch|hsla?|color)\([^)]*\)|#[0-9a-f]+|\b[a-z]+\b/i)?.[0] ?? ""
        if (transparent(color)) continue
        const alpha = color.match(/[,/]\s*([\d.]+%?)\s*\)$/)?.[1]
        if (alpha !== undefined && parseFloat(alpha) / (alpha.endsWith("%") ? 100 : 1) < 0.15) continue
        const [x = 0, y = 0, , spread = 0] = (shadow.replace(/[a-z]+\([^)]*\)/i, "").match(/-?[\d.]+px/g) ?? []).map(px)
        if (spread <= 0) continue // a soft drop shadow:  its fade cut is no edge cut off
        out.top = Math.max(out.top, spread - y, 0)
        out.bottom = Math.max(out.bottom, spread + y, 0)
        out.left = Math.max(out.left, spread - x, 0)
        out.right = Math.max(out.right, spread + x, 0)
      }
    }
    return Object.values(out).some((reach) => reach >= 0) ? out : null
  }

  const establishesFixedBlock = (style) =>
    style.transform !== "none" ||
    style.perspective !== "none" ||
    style.filter !== "none" ||
    /paint|layout|strict|content/.test(style.contain) ||
    /transform|perspective|filter/.test(style.willChange) ||
    (style.containerType && style.containerType !== "normal")

  /** The boxes that clip `el`, innermost first. */
  function clippers(el, style) {
    const found = []
    let needs = style.position // what the next containing block must be:  fixed, absolute, or any box
    for (let box = parentOf(el); box && box.nodeType === 1; box = parentOf(box)) {
      const boxStyle = getComputedStyle(box)
      if (boxStyle.display === "contents") continue // no box of its own (a slot):  it clips nothing
      const isBlock =
        needs === "fixed"
          ? establishesFixedBlock(boxStyle)
          : needs === "absolute"
            ? boxStyle.position !== "static" || establishesFixedBlock(boxStyle)
            : true
      if (isBlock) {
        const clipsX = boxStyle.overflowX !== "visible" || /paint|strict|content/.test(boxStyle.contain)
        const clipsY = boxStyle.overflowY !== "visible" || /paint|strict|content/.test(boxStyle.contain)
        if ((clipsX || clipsY) && box !== document.documentElement && box !== document.body)
          found.push({ box, style: boxStyle, clipsX, clipsY })
        needs = /fixed|absolute/.test(boxStyle.position) ? boxStyle.position : "static"
      }
      // the top layer is drawn over everything:  nothing round it clips it
      if (box.matches(":modal, :popover-open")) break
    }
    return found
  }

  function pathOf(el) {
    const parts = []
    for (let node = el; node && node.nodeType === 1 && parts.length < 8; node = parentOf(node)) {
      let part = node.localName
      if (node.id) part += `#${node.id}`
      else if (typeof node.className === "string" && node.className.trim())
        part += "." + node.className.trim().split(/\s+/).slice(0, 2).join(".")
      const name = node.getAttribute("name") ?? node.getAttribute("aria-label") ?? node.getAttribute("label")
      if (name) part += `[${name.slice(0, 30)}]`
      parts.unshift(part)
    }
    return parts.join(" > ")
  }

  const focus = scope ? [...deep(document)].find((el) => el.hasAttribute("data-clip-check-focus")) : null
  const inScope = (el) => {
    if (!focus) return true
    for (let node = focus; node; node = parentOf(node)) if (node === el) return true // its wrappers' :focus-within
    for (let node = el; node; node = parentOf(node)) if (node === focus) return true // its own parts
    return false
  }

  const cuts = []
  for (const el of deep(document)) {
    if (!inScope(el)) continue
    const style = getComputedStyle(el)
    const reach = decoration(style)
    if (!reach) continue
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const rect = el.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) continue
    const paint = {
      top: rect.top - Math.max(reach.top, 0),
      bottom: rect.bottom + Math.max(reach.bottom, 0),
      left: rect.left - Math.max(reach.left, 0),
      right: rect.right + Math.max(reach.right, 0)
    }
    const cut = { top: 0, right: 0, bottom: 0, left: 0 }
    let by = null
    let hidden = false
    // what of it is still on screen, box by box outwards:  a box round a scroller clips what the scroller shows, so a
    // side the scroller already hid (scrolled away) isn't this element's edge any more
    const shown = { ...paint }
    for (const { box, style: boxStyle, clipsX, clipsY } of clippers(el, style)) {
      const outer = box.getBoundingClientRect()
      const clip = {
        left: outer.left + box.clientLeft,
        top: outer.top + box.clientTop,
        right: outer.left + box.clientLeft + box.clientWidth,
        bottom: outer.top + box.clientTop + box.clientHeight
      }
      // `overflow: clip` draws as far out as its `overflow-clip-margin`
      const margin = /clip/.test(boxStyle.overflowX + boxStyle.overflowY) ? px(boxStyle.overflowClipMargin) : 0
      if (margin)
        for (const [side, sign] of [
          ["left", -1],
          ["top", -1],
          ["right", 1],
          ["bottom", 1]
        ])
          clip[side] += sign * margin
      // wholly out of the box:  scrolled away or folded up, not an edge cut off
      if (
        (clipsX && (shown.right <= clip.left || shown.left >= clip.right)) ||
        (clipsY && (shown.bottom <= clip.top || shown.top >= clip.bottom))
      ) {
        hidden = true
        break
      }
      // a box that scrolls on an axis:  its scrolled content's own edges cut, not the edge of what's in view
      const scrolls = (overflow) => /auto|scroll/.test(overflow)
      const edge = { ...clip }
      if (scrolls(boxStyle.overflowX)) {
        edge.left = clip.left - box.scrollLeft
        // the border box is in the scrollable overflow:  only what paints past it (a ring) is lost past the far end
        edge.right = Math.max(clip.left - box.scrollLeft + box.scrollWidth, Math.min(rect.right, shown.right))
      }
      if (scrolls(boxStyle.overflowY)) {
        edge.top = clip.top - box.scrollTop
        edge.bottom = Math.max(clip.top - box.scrollTop + box.scrollHeight, Math.min(rect.bottom, shown.bottom))
      }
      const sides = {
        top: clipsY ? edge.top - shown.top : 0,
        bottom: clipsY ? shown.bottom - edge.bottom : 0,
        left: clipsX ? edge.left - shown.left : 0,
        right: clipsX ? shown.right - edge.right : 0
      }
      for (const side in sides) {
        if (reach[side] < 0) continue // nothing drawn on that side
        if (shown[side] !== paint[side]) continue // a box inside already hid that side:  not its edge on screen
        if (sides[side] > cut[side]) {
          cut[side] = sides[side]
          by = box
        }
      }
      if (clipsX) {
        shown.left = Math.max(shown.left, clip.left)
        shown.right = Math.min(shown.right, clip.right)
      }
      if (clipsY) {
        shown.top = Math.max(shown.top, clip.top)
        shown.bottom = Math.min(shown.bottom, clip.bottom)
      }
    }
    if (hidden) continue
    const worst = Math.max(...Object.values(cut))
    if (worst >= MIN) {
      cuts.push({
        path: pathOf(el),
        by: by ? pathOf(by).split(" > ").slice(-3).join(" > ") : "",
        cut: Object.fromEntries(
          Object.entries(cut)
            .filter(([, value]) => value >= MIN)
            .map(([side, value]) => [side, Math.round(value * 10) / 10])
        )
      })
    }
  }
  return cuts
}

/**
 * Runs in the page:  `index` -1 numbers each input, button, tab and link in view, and says how many;  else marks the
 * one of that number as the one to check (`data-clip-check-focus`), and says where it is.
 * - SELF-CONTAINED, as `findCuts()`
 */
export function markFocusable(index) {
  const parentOf = (el) =>
    el.assignedSlot ?? el.parentElement ?? (el.parentNode instanceof ShadowRoot ? el.parentNode.host : null)
  function* deep(root) {
    for (const el of root.querySelectorAll("*")) {
      yield el
      if (el.shadowRoot) yield* deep(el.shadowRoot)
    }
  }
  const all = [...deep(document)]
  for (const el of all) el.removeAttribute("data-clip-check-focus")
  const shown = (el) => {
    if (el.disabled || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
    const rect = el.getBoundingClientRect()
    return (
      rect.width >= 1 &&
      rect.height >= 1 &&
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < innerHeight &&
      rect.left < innerWidth
    )
  }
  if (index < 0) {
    let count = 0
    for (const el of all) {
      el.removeAttribute("data-clip-check-n")
      if (
        !el.matches(
          "input:not([type=hidden]), textarea, select, button, a[href], [role=button], [role=tab], [tabindex]:not([tabindex='-1'])"
        )
      )
        continue
      if (shown(el)) el.setAttribute("data-clip-check-n", String(count++))
    }
    return { count }
  }
  const el = all.find((node) => node.getAttribute("data-clip-check-n") === String(index))
  if (!el || !shown(el)) return { count: 0 }
  el.setAttribute("data-clip-check-focus", "")
  const rect = el.getBoundingClientRect()
  let label = el.localName
  const name = el.getAttribute("aria-label") ?? el.getAttribute("name") ?? el.textContent?.trim().slice(0, 24)
  if (name) label += `[${name}]`
  for (let node = parentOf(el); node; node = parentOf(node))
    if (node.localName.includes("-")) {
      label = `${node.localName} > ${label}`
      break
    }
  return { count: 1, label, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}
