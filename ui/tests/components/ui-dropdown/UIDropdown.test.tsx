import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { userEvent } from "vite-plus/test/browser"
import { flush } from "solid-js"
import { render } from "@solidjs/web"

import { UI } from "spell/ui/runtime"
import type { DropdownOptions } from "spell/ui/components/components.types"
import { FlagCountry } from "spell/ui/components/ui-flag"
import { expectAccessible } from "spell/test-helpers/A11y"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import type { DOMElement } from "spell/element"
import { MOST_AT_ONCE, drawnInWindow } from "spell/element/drawnWindow"

import "spell/ui/components/ui-dropdown"
import "spell/ui/components/ui-input"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-dropdown/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** A dropdown's DOM element, with its rich properties. */
type Dropdown = DOMElement & { value: unknown; options: DropdownOptions | undefined; open: unknown }

/** Pieces of a rendered dropdown. */
function parts(host: Dropdown) {
  const root = host.shadowRoot!.firstElementChild as HTMLElement
  return {
    root,
    combobox: root.querySelector<HTMLElement>("[role=combobox]")!,
    menu: root.querySelector<HTMLElement>("[role=listbox]")!,
    text: root.querySelector<HTMLElement>("[part~=text]")!,
    rows: () => [...root.querySelectorAll<HTMLElement>("[role=option]")],
    labels: () => [...root.querySelectorAll<HTMLElement>("[part~=label]")].map((label) => label.textContent),
    highlighted: () => root.querySelector<HTMLElement>(".selected.item")?.textContent ?? undefined
  }
}

/** Render a dropdown and return it. */
async function dropdown(html: string) {
  const host = await ElementFixture.render<Dropdown>(html)
  return { host, ...parts(host) }
}

/** Gender selection with two slotted items. */
const GENDER = `<ui-dropdown selection placeholder="Gender" name="gender">
  <ui-item value="male">Male</ui-item><ui-item value="female">Female</ui-item><ui-item value="other">Other</ui-item>
</ui-dropdown>`

/** A short type-ahead pause (`UIDropdown.typeAheadDelay`, 500 ms by default), set on the instance under test. */
const TYPE_AHEAD_DELAY = 20

/**
 * How long WebKit takes to reset the page scroll after the previous tests (focused dropdowns, now removed):
 * a REAL wait, since nothing announces it.
 */
const WEBKIT_SCROLL_RESET_MS = 100

/** Collect `detail`s of `name` events. */
function record(host: Element, name: string) {
  const details: unknown[] = []
  host.addEventListener(name, (event) => details.push((event as CustomEvent).detail))
  return details
}

beforeEach(async () => {
  await UI.load()
  // Escape through a keyboard binding rather than `CloseWatcher`, so every test can press it
  UI.overlays.useCloseWatcher = false
})

afterEach(() => UI.overlays.dispose())

////////////////
// ## Markup
////////////////

describe("<ui-dropdown> markup", () => {
  it("renders the contract:  classes, order, combobox ARIA", async () => {
    const { root, combobox, menu, text } = await dropdown(GENDER)
    expect(root.className).toBe("ui selection dropdown")
    expect([...root.children].map((child) => child.className)).toEqual([
      "trigger",
      "text default",
      "dropdown icon",
      "menu",
      ""
    ])
    expect(text.textContent).toBe("Gender")
    expect(combobox.localName).toBe("button")
    expect(combobox.getAttribute("aria-expanded")).toBe("false")
    expect(combobox.getAttribute("aria-controls")).toBe(menu.id)
    expect(combobox.getAttribute("aria-label")).toBe("Gender")
    expect(menu.getAttribute("popover")).toBe("manual")
  })

  it("is named by a <label for> when it has no `label`", async () => {
    const page = await ElementFixture.render(
      `<div><label for="size">Size</label><ui-dropdown id="size" selection><ui-item>S</ui-item></ui-dropdown></div>`
    )
    const { combobox, menu } = parts(page.querySelector<Dropdown>("ui-dropdown")!)
    await expect.poll(() => combobox.getAttribute("aria-label")).toBe("Size")
    expect(menu.getAttribute("aria-label")).toBe("Size")
  })

  it("renders the `icon` slot inside `.dropdown.icon` only while it is occupied (the caret is `:empty`)", async () => {
    const { host, root } = await dropdown(GENDER)
    const icon = root.querySelector(".dropdown.icon")!
    expect(icon.matches(":empty")).toBe(true)
    expect(getComputedStyle(icon, "::before").content).not.toBe("none")
    const custom = document.createElement("span")
    custom.slot = "icon"
    custom.textContent = "v"
    host.append(custom)
    await expect.poll(() => icon.querySelector("slot")).not.toBeNull()
    expect(icon.matches(":empty")).toBe(false)
    custom.remove()
    await expect.poll(() => icon.matches(":empty")).toBe(true)
  })

  it("draws an option's `flag` as <ui-flag> does:  codes, ZWJ and subdivision flags;  other text as is", async () => {
    const { combobox, rows } = await dropdown(`<ui-dropdown selection>
      <ui-item flag="FR">France</ui-item><ui-item flag="gb-eng">England</ui-item>
      <ui-item flag="rainbow">Pride</ui-item><ui-item flag="atlantis">Atlantis</ui-item>
    </ui-dropdown>`)
    combobox.click()
    await ElementFixture.tick()
    const flags = rows().map((row) => row.querySelector(".flag")!.textContent)
    const country = ["fr", "gb-eng", "rainbow"].map((code) => new FlagCountry(code).emoji)
    expect(flags).toEqual([...country, "atlantis"])
    expect(country.every(Boolean)).toBe(true)
  })

  it("anchors the menu to the root", async () => {
    const { root, menu, combobox } = await dropdown(GENDER)
    const anchor = root.style.getPropertyValue("anchor-name")
    expect(anchor).toMatch(/^--ui-dropdown-\d+$/)
    combobox.click()
    await ElementFixture.tick()
    expect(getComputedStyle(root).anchorName).toBe(anchor)
    expect(getComputedStyle(menu).positionAnchor).toBe(anchor)
  })

  it('a dashed divider (`<ui-item kind="divider" appearance="dashed">`):  a `divider dashed` row, 2px dashed', async () => {
    const { menu, combobox } = await dropdown(
      `<ui-dropdown selection placeholder="File"><ui-item>Open</ui-item>` +
        `<ui-item kind="divider" appearance="dashed"></ui-item><ui-item kind="divider"></ui-item>` +
        `<ui-item>Quit</ui-item></ui-dropdown>`
    )
    combobox.click()
    await ElementFixture.tick()
    const [dashed, plain] = [...menu.querySelectorAll<HTMLElement>(".divider")]
    expect([dashed!.className, plain!.className]).toEqual(["divider dashed", "divider"])
    const line = getComputedStyle(dashed!)
    expect([line.borderTopStyle, line.borderTopWidth]).toEqual(["dashed", "2px"])
    expect(getComputedStyle(plain!).borderTopStyle).toBe("solid")
  })
})

////////////////
// ## Open / close
////////////////

describe("<ui-dropdown> open / close", () => {
  it("opens and closes with clicks, with ui-opening / ui-closing", async () => {
    const { host, root, menu, combobox, rows } = await dropdown(GENDER)
    const opens = record(host, "ui-opening")
    const closes = record(host, "ui-closing")
    combobox.click()
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(true)
    expect(root.classList.contains("active")).toBe(true)
    expect(host.matches(":state(open)")).toBe(true)
    expect(combobox.getAttribute("aria-expanded")).toBe("true")
    expect(rows().map((row) => row.textContent)).toEqual(["Male", "Female", "Other"])
    expect(opens).toEqual([expect.objectContaining({ open: true })])
    combobox.click()
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(false)
    expect(closes).toEqual([expect.objectContaining({ open: false })])
  })

  it("stays closed when ui-opening is cancelled", async () => {
    const { host, menu, combobox } = await dropdown(GENDER)
    host.addEventListener("ui-opening", (event) => event.preventDefault())
    combobox.click()
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(false)
  })

  it("stays open when ui-closing is cancelled", async () => {
    const { host, menu, combobox } = await dropdown(GENDER)
    host.addEventListener("ui-closing", (event) => event.preventDefault())
    combobox.click()
    await ElementFixture.tick()
    combobox.click()
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(true)
  })

  it("opens and closes from the `open` property", async () => {
    const { host, menu } = await dropdown(GENDER)
    host.open = true
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(true)
    expect(host.getAttribute("open")).toBe("")
    host.open = false
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(false)
  })

  it("closes on an outside click", async () => {
    const { menu, combobox } = await dropdown(GENDER)
    await userEvent.click(combobox)
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(true)
    // a real element below the dropdown:  a click at the body's corner can land ON the dropdown (WebKit's layout)
    const outside = await ElementFixture.render(`<p style="margin-top: 200px">Outside</p>`)
    await userEvent.click(outside)
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(false)
  })

  it("lets the chosen text be selected while open, and a plain click on it still closes", async () => {
    const { menu, combobox, text, root } = await dropdown(GENDER)
    expect(getComputedStyle(combobox).pointerEvents).toBe("auto")
    await userEvent.click(combobox)
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(true)
    // open:  the trigger is out of the way and the text selectable
    expect(getComputedStyle(combobox).pointerEvents).toBe("none")
    expect(getComputedStyle(root).userSelect).toBe("text")
    // a press, a selection, a release:  the menu stays, focus returns to the combobox
    text.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, composed: true }))
    combobox.dispatchEvent(new FocusEvent("blur", { relatedTarget: null }))
    window.getSelection()?.selectAllChildren(text)
    text.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(true)
    // a click that selects nothing closes it
    window.getSelection()?.removeAllRanges()
    text.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, composed: true }))
    text.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(false)
    expect(getComputedStyle(combobox).pointerEvents).toBe("auto")
    // the keyboard still works
    combobox.focus()
    await userEvent.keyboard("{ArrowDown}")
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(true)
    await userEvent.keyboard("{Escape}")
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(false)
  })

  it("releases its overlay when removed while open, and takes it back when re-attached (keepAlive)", async () => {
    const { host, combobox } = await dropdown(GENDER)
    combobox.click()
    await ElementFixture.tick()
    expect(UI.overlays.entries).toHaveLength(1)
    const parent = host.parentElement!
    host.remove()
    // `isConnected` follows a microtask late (lifecycle methods may run inside a Solid render)
    await ElementFixture.tick()
    await ElementFixture.tick()
    expect(UI.overlays.entries).toHaveLength(0)
    // `keepAlive`:  the SAME component, still open, comes back with the element
    parent.append(host)
    await ElementFixture.tick()
    await ElementFixture.tick()
    expect(host.matches(":state(open)")).toBe(true)
    expect(UI.overlays.entries).toHaveLength(1)
    host.remove()
    await ElementFixture.tick()
    await ElementFixture.tick()
  })

  it("keeps its state when moved to another container (keepAlive:  no re-render)", async () => {
    const page = await ElementFixture.render(`<main><div>${GENDER}</div><section></section></main>`)
    const host = page.querySelector<Dropdown>("ui-dropdown")!
    const component = host.component
    parts(host).combobox.click()
    await ElementFixture.tick()
    const { rows } = parts(host)
    rows()[1]!.click()
    await ElementFixture.tick()
    expect(host.value).toBe("female")
    const button = host.shadowRoot!.querySelector("[role=combobox]")
    page.querySelector("section")!.append(host)
    await ElementFixture.tick()
    expect(host.component).toBe(component)
    expect(host.shadowRoot!.querySelector("[role=combobox]")).toBe(button)
    expect(parts(host).text.textContent).toBe("Female")
  })

  it("Escape closes only the top overlay", async () => {
    const { menu, combobox } = await dropdown(GENDER)
    await userEvent.click(combobox)
    await ElementFixture.tick()
    const onDismiss = vi.fn()
    const top = { element: document.createElement("div"), kind: "modal" as const, onDismiss }
    UI.overlays.open(top)
    await userEvent.keyboard("{Escape}")
    await ElementFixture.tick()
    expect(onDismiss).toHaveBeenCalledOnce()
    expect(menu.matches(":popover-open")).toBe(true)
    UI.overlays.close(top)
    combobox.focus()
    await userEvent.keyboard("{Escape}")
    await ElementFixture.tick()
    expect(menu.matches(":popover-open")).toBe(false)
  })
})

////////////////
// ## Keyboard
////////////////

describe("<ui-dropdown> keyboard", () => {
  it("opens, navigates and selects (combobox pattern)", async () => {
    const { host, combobox, text, highlighted } = await dropdown(GENDER)
    const changes = record(host, "ui-changed")
    combobox.focus()
    await userEvent.keyboard("{ArrowDown}")
    await ElementFixture.tick()
    expect(combobox.getAttribute("aria-expanded")).toBe("true")
    expect(highlighted()).toBe("Male")
    await userEvent.keyboard("{ArrowDown}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Female")
    const active = combobox.getAttribute("aria-activedescendant")!
    expect(host.shadowRoot!.getElementById(active)!.textContent).toBe("Female")
    await userEvent.keyboard("{End}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Other")
    await userEvent.keyboard("{Home}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Male")
    await userEvent.keyboard("{PageDown}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Other")
    await userEvent.keyboard("{ArrowUp}{Enter}")
    await ElementFixture.tick()
    expect(changes).toEqual([expect.objectContaining({ value: "female" })])
    expect(text.textContent).toBe("Female")
    expect(combobox.getAttribute("aria-expanded")).toBe("false")
    expect(host.value).toBe("female")
  })

  it("Space selects the highlighted option and closes", async () => {
    const { host, combobox, text } = await dropdown(GENDER)
    combobox.focus()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}")
    await ElementFixture.tick()
    await userEvent.keyboard(" ")
    await ElementFixture.tick()
    expect(host.value).toBe("female")
    expect(text.textContent).toBe("Female")
    expect(combobox.getAttribute("aria-expanded")).toBe("false")
  })

  it("type-ahead highlights by text", async () => {
    const { host, combobox, highlighted } = await dropdown(GENDER)
    ;(host.component as unknown as { typeAheadDelay: number }).typeAheadDelay = TYPE_AHEAD_DELAY
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    combobox.focus()
    await userEvent.keyboard("o")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Other")
    await userEvent.keyboard("{ArrowUp}")
    // the pause that ends a type-ahead search
    await vi.advanceTimersByTimeAsync(TYPE_AHEAD_DELAY)
    await userEvent.keyboard("f")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Female")
  })
})

////////////////
// ## Columns and groups
////////////////

/** Two headed columns, the first longer, and a footer button. */
const PRODUCE = `<ui-dropdown selection columns="2" placeholder="Produce">
  <ui-item-group>
    <ui-item-header>Fruits</ui-item-header>
    <ui-item value="apple">Apple</ui-item><ui-item value="banana">Banana</ui-item><ui-item value="cherry">Cherry</ui-item>
  </ui-item-group>
  <ui-item-group>
    <ui-item-header>Vegetables</ui-item-header>
    <ui-item value="carrot">Carrot</ui-item><ui-item value="leek">Leek</ui-item>
  </ui-item-group>
  <button slot="footer" type="button">Add produce</button>
</ui-dropdown>`

describe("<ui-dropdown> columns and groups", () => {
  /** Open `html`'s dropdown by keyboard, and return its pieces. */
  async function opened(html: string) {
    const pieces = await dropdown(html)
    pieces.combobox.focus()
    await userEvent.keyboard("{ArrowDown}")
    await ElementFixture.tick()
    return pieces
  }

  /** The rendered groups:  each one's name (its heading's words) and its rows' words. */
  function groupsOf(menu: HTMLElement) {
    return [...menu.querySelectorAll<HTMLElement>(":scope > .group")].map((group) => ({
      name:
        menu.getRootNode() instanceof ShadowRoot && group.getAttribute("aria-labelledby")
          ? (menu.getRootNode() as ShadowRoot).getElementById(group.getAttribute("aria-labelledby")!)!.textContent
          : undefined,
      rows: [...group.querySelectorAll("[role=option]")].map((row) => row.textContent)
    }))
  }

  it("draws each group as a named column, `columns` of them across, the footer under them", async () => {
    const { root, menu } = await opened(PRODUCE)
    const popover = root.querySelector<HTMLElement>(".menu")!
    // a listbox holds only options and groups:  with a footer, it's a box inside the menu, the footer beside it
    expect(popover.role).toBe(null)
    expect(menu.parentElement).toBe(popover)
    expect(groupsOf(menu)).toEqual([
      { name: "Fruits", rows: ["Apple", "Banana", "Cherry"] },
      { name: "Vegetables", rows: ["Carrot", "Leek"] }
    ])
    expect([...menu.querySelectorAll(".group")].map((group) => group.getAttribute("role"))).toEqual(["group", "group"])
    expect(getComputedStyle(menu).display).toBe("grid")
    const [fruits, vegetables] = [...menu.querySelectorAll<HTMLElement>(".group")].map((group) =>
      group.getBoundingClientRect()
    )
    expect(vegetables!.left).toBeGreaterThanOrEqual(fruits!.right - 1)
    expect(vegetables!.top).toBe(fruits!.top)
    const footer = popover.querySelector<HTMLElement>(":scope > .footer")!.getBoundingClientRect()
    expect(footer.top).toBeGreaterThanOrEqual(fruits!.bottom - 1)
    expect(footer.width).toBeCloseTo(popover.clientWidth, 0)
    expect(getComputedStyle(popover.querySelector(".footer")!).borderTopStyle).toBe("solid")
  })

  it("puts a third group on a next row", async () => {
    const { menu } = await opened(
      PRODUCE.replace(
        "</ui-item-group>\n  <button",
        "</ui-item-group><ui-item-group><ui-item-header>Herbs</ui-item-header><ui-item>Basil</ui-item></ui-item-group>\n  <button"
      )
    )
    const [fruits, , herbs] = [...menu.querySelectorAll<HTMLElement>(".group")].map((group) =>
      group.getBoundingClientRect()
    )
    expect(herbs!.left).toBe(fruits!.left)
    expect(herbs!.top).toBeGreaterThanOrEqual(fruits!.bottom - 1)
  })

  it("without `columns`, draws its groups as headed blocks in one list", async () => {
    const { menu } = await opened(PRODUCE.replace(' columns="2"', ""))
    expect(getComputedStyle(menu).display).toBe("block")
    expect(groupsOf(menu).map((group) => group.name)).toEqual(["Fruits", "Vegetables"])
    const [fruits, vegetables] = [...menu.querySelectorAll<HTMLElement>(".group")].map((group) =>
      group.getBoundingClientRect()
    )
    expect(vegetables!.top).toBeGreaterThanOrEqual(fruits!.bottom - 1)
  })

  it("`columns` with no groups flows its items across the columns, as before", async () => {
    const { rows } = await opened(
      `<ui-dropdown selection columns="2" placeholder="Pick"><ui-item>A</ui-item><ui-item>B</ui-item><ui-item>C</ui-item></ui-dropdown>`
    )
    const [a, b, c] = rows().map((row) => row.getBoundingClientRect())
    expect(b!.top).toBe(a!.top)
    expect(b!.left).toBeGreaterThan(a!.left)
    expect(c!.left).toBe(a!.left)
  })

  it("Down goes on from a column's last choice to the next column's first;  Up comes back", async () => {
    const { highlighted } = await opened(PRODUCE)
    expect(highlighted()).toBe("Apple")
    await userEvent.keyboard("{ArrowDown}{ArrowDown}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Cherry")
    await userEvent.keyboard("{ArrowDown}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Carrot")
    await userEvent.keyboard("{ArrowUp}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Cherry")
  })

  it("Right and Left go to the same row of the column beside, else its last;  not past the ends", async () => {
    const { highlighted } = await opened(PRODUCE)
    await userEvent.keyboard("{ArrowDown}{ArrowRight}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Leek")
    await userEvent.keyboard("{ArrowRight}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Leek")
    await userEvent.keyboard("{ArrowLeft}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Banana")
    await userEvent.keyboard("{ArrowDown}{ArrowRight}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Leek")
  })

  it("a search hides a column with no match, heading too, and Left / Right stay the text cursor's", async () => {
    const { host, combobox, menu, highlighted } = await dropdown(
      PRODUCE.replace("<ui-dropdown selection", "<ui-dropdown search selection")
    )
    await userEvent.type(combobox, "err")
    await ElementFixture.tick()
    expect(groupsOf(menu)).toEqual([{ name: "Fruits", rows: ["Cherry"] }])
    expect(menu.textContent).not.toContain("Vegetables")
    await userEvent.clear(combobox)
    await userEvent.type(combobox, "a")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Apple")
    await userEvent.keyboard("{ArrowRight}")
    await ElementFixture.tick()
    expect(highlighted()).toBe("Apple")
    expect(host.value).toBeFalsy()
  })

  it("Tab moves into the footer;  its click runs its own action, picks nothing and closes the menu", async () => {
    const { host, combobox, highlighted } = await opened(PRODUCE)
    const button = host.querySelector("button")!
    const clicks = vi.fn()
    button.addEventListener("click", clicks)
    const changes = record(host, "ui-changed")
    expect(highlighted()).toBe("Apple")
    await userEvent.keyboard("{Tab}")
    await ElementFixture.tick()
    expect(document.activeElement).toBe(button)
    expect(combobox.getAttribute("aria-expanded")).toBe("true")
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    await ElementFixture.tick()
    expect(host.shadowRoot!.activeElement).toBe(combobox)
    expect(combobox.getAttribute("aria-expanded")).toBe("true")
    await userEvent.click(button)
    await ElementFixture.tick()
    expect(clicks).toHaveBeenCalledTimes(1)
    expect(changes).toEqual([])
    expect(host.value).toBeFalsy()
    expect(combobox.getAttribute("aria-expanded")).toBe("false")
  })

  it("without a footer, Tab closes the menu as before", async () => {
    const { combobox } = await opened(PRODUCE.replace(/<button slot="footer"[^]*?<\/button>/, ""))
    await userEvent.keyboard("{Tab}")
    await ElementFixture.tick()
    expect(combobox.getAttribute("aria-expanded")).toBe("false")
  })

  it("passes axe open, with its groups and footer", async () => {
    const { host } = await opened(PRODUCE)
    await expectAccessible(host)
  })
})

////////////////
// ## Search
////////////////

describe("<ui-dropdown> search", () => {
  it("filters, marks matches and dispatches ui-search", async () => {
    const { host, combobox, rows } = await dropdown(
      `<ui-dropdown search selection placeholder="Country"></ui-dropdown>`
    )
    host.options = [
      { value: "de", text: "Germany" },
      { value: "fr", text: "France" },
      { value: "gh", text: "Ghana" }
    ]
    const searches = record(host, "ui-searched")
    expect(combobox.localName).toBe("input")
    await userEvent.type(combobox, "an")
    await ElementFixture.tick()
    expect(rows().map((row) => row.textContent)).toEqual(["Germany", "France", "Ghana"])
    await userEvent.type(combobox, "a")
    await ElementFixture.tick()
    expect(rows().map((row) => row.textContent)).toEqual(["Ghana"])
    expect(rows()[0]!.querySelector("mark")!.textContent).toBe("ana")
    expect(searches.map((detail) => (detail as { query: string }).query)).toEqual(["a", "an", "ana"])
    await userEvent.keyboard("{Enter}")
    await ElementFixture.tick()
    expect(host.value).toBe("gh")
    expect((combobox as HTMLInputElement).value).toBe("")
  })

  it("shows the no-results message", async () => {
    const { host, combobox, root } = await dropdown(
      `<ui-dropdown search selection no-results-text="Nada"></ui-dropdown>`
    )
    host.options = [{ value: "a", text: "Alpha" }]
    await userEvent.type(combobox, "zz")
    await ElementFixture.tick()
    expect(root.querySelector(".message")!.textContent).toBe("Nada")
  })

  it("adds new values with allow-additions", async () => {
    const { host, combobox, rows, labels } = await dropdown(
      `<ui-dropdown search multiple selection allow-additions placeholder="Tags"><ui-item>React</ui-item></ui-dropdown>`
    )
    const adds = record(host, "ui-added")
    await userEvent.type(combobox, "Svelte")
    await ElementFixture.tick()
    expect(rows()[0]!.textContent).toBe("Add Svelte")
    await userEvent.keyboard("{Enter}")
    await ElementFixture.tick()
    expect(adds).toEqual([expect.objectContaining({ value: "Svelte" })])
    expect(host.value).toEqual(["Svelte"])
    expect(labels()).toEqual(["Svelte"])
  })
  it("finds an item past what a long list of items has drawn", async () => {
    const { host, combobox, rows } = await dropdown(
      `<ui-dropdown search selection placeholder="Netlist"></ui-dropdown>`
    )
    // a long `<for>` of items:  only its first lot drawn, the rest when asked
    const names = Array.from({ length: MOST_AT_ONCE * 3 }, (_, index) => `board ${index + 1}`)
    const dispose = render(
      () =>
        drawnInWindow({
          items: () => names,
          drawItem: (name) => {
            const item = document.createElement("ui-item")
            item.textContent = name
            return item as unknown as Element
          }
        }),
      host
    )
    onTestFinished(dispose)
    flush()
    await ElementFixture.tick()
    expect(host.querySelectorAll("ui-item")).toHaveLength(MOST_AT_ONCE)
    await userEvent.type(combobox, `board ${MOST_AT_ONCE * 3}`)
    await expect.poll(() => rows().map((row) => row.textContent)).toEqual([`board ${MOST_AT_ONCE * 3}`])
  })

  it("its options read again while open:  stays where it was scrolled, not back at the highlight", async () => {
    const { host, combobox, menu, highlighted } = await dropdown(
      `<ui-dropdown selection placeholder="Board"></ui-dropdown>`
    )
    const boards = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ value: `${index}`, text: `board ${index}` }))
    host.options = boards(60)
    await userEvent.click(combobox)
    await ElementFixture.tick()
    expect(highlighted()).toBe("board 0")
    await expect.poll(() => menu.scrollHeight).toBeGreaterThan(menu.clientHeight + 400)
    menu.scrollTop = 400
    // the same options and more, as new objects:  as a long list's next lot is read
    host.options = boards(80)
    await ElementFixture.tick()
    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(menu.scrollTop).toBe(400)
  })

  it("scrolled to its end without searching, reaches every item of a long list", async () => {
    const { host, menu, rows } = await dropdown(`<ui-dropdown selection placeholder="Board"></ui-dropdown>`)
    const names = Array.from({ length: MOST_AT_ONCE * 3 }, (_, index) => `board ${index + 1}`)
    const dispose = render(
      () =>
        drawnInWindow({
          items: () => names,
          drawItem: (name) => {
            const item = document.createElement("ui-item")
            item.textContent = name
            return item as unknown as Element
          }
        }),
      host
    )
    onTestFinished(dispose)
    flush()
    host.open = true
    await ElementFixture.tick()
    expect(rows()).toHaveLength(MOST_AT_ONCE)
    // the next lot drawn as it nears its end, staying where it was scrolled to
    menu.scrollTop = menu.scrollHeight
    await expect.poll(() => rows().length).toBeGreaterThan(MOST_AT_ONCE)
    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(menu.scrollTop).toBeGreaterThan(0)
    // scrolled to its end, again and again, as a person would
    await expect
      .poll(() => {
        menu.scrollTop = menu.scrollHeight
        menu.dispatchEvent(new Event("scroll"))
        return rows().length
      })
      .toBe(MOST_AT_ONCE * 3)
    // at its end, the pointer over its last row:  highlighted, and the menu stays at its end
    menu.scrollTop = menu.scrollHeight
    const end = menu.scrollTop
    expect(end).toBeGreaterThan(0)
    await userEvent.hover(rows().at(-1)!)
    await expect.poll(() => rows().at(-1)!.classList.contains("selected")).toBe(true)
    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(menu.scrollTop).toBe(end)
  })
})

////////////////
// ## Multiple
////////////////

describe("<ui-dropdown> multiple", () => {
  const SKILLS = `<ui-dropdown multiple search selection placeholder="Skills" name="skills" value="css">
    <ui-item value="angular">Angular</ui-item><ui-item value="css">CSS</ui-item><ui-item value="html">HTML</ui-item>
  </ui-dropdown>`

  it("adds and removes labels, with ui-added / ui-removed", async () => {
    const { host, combobox, rows, labels, root } = await dropdown(SKILLS)
    const adds = record(host, "ui-added")
    const removes = record(host, "ui-removed")
    expect(labels()).toEqual(["CSS"])
    combobox.focus()
    combobox.click()
    await ElementFixture.tick()
    expect(rows().map((row) => row.textContent)).toEqual(["Angular", "HTML"])
    rows()[1]!.click()
    await ElementFixture.tick()
    expect(labels()).toEqual(["CSS", "HTML"])
    expect(adds).toEqual([expect.objectContaining({ value: "html" })])
    root.querySelector<HTMLElement>("[part~=label] .delete")!.click()
    await ElementFixture.tick()
    expect(labels()).toEqual(["HTML"])
    expect(removes).toEqual([expect.objectContaining({ value: "css" })])
    expect(host.value).toEqual(["html"])
  })

  it("Backspace in an empty search removes the last label", async () => {
    const { host, combobox, labels } = await dropdown(SKILLS)
    combobox.focus()
    await userEvent.keyboard("{Backspace}")
    await ElementFixture.tick()
    expect(labels()).toEqual([])
    expect(host.value).toEqual([])
  })

  it("respects max-selections", async () => {
    const { host, combobox, rows, labels } = await dropdown(SKILLS.replace("multiple", 'multiple max-selections="1"'))
    combobox.click()
    await ElementFixture.tick()
    rows()[0]!.click()
    await ElementFixture.tick()
    expect(labels()).toEqual(["CSS"])
    expect(host.value).toBe("css")
  })
})

////////////////
// ## Value
////////////////

describe("<ui-dropdown> value", () => {
  it("takes a slotted item's `selected`, or its alias `active`, as the value", async () => {
    const { host, text } = await dropdown(GENDER.replace('value="female"', 'value="female" active'))
    await ElementFixture.settle(host)
    expect(text.textContent).toBe("Female")
  })

  it('reads a slotted item\'s bare `icon="true"` as no glyph name, before and after the item upgrades', async () => {
    const { host } = await dropdown(
      `<ui-dropdown selection placeholder="Pick"><ui-item value="a" icon="true">A</ui-item></ui-dropdown>`
    )
    const component = host.component as unknown as { items: { entries: readonly { icon?: unknown }[] } }
    expect(component.items.entries[0]!.icon).toBeUndefined()
    await ElementFixture.settle(host)
    expect(component.items.entries[0]!.icon).toBeUndefined()
  })

  it("clears with the clear button", async () => {
    const { host, root, text } = await dropdown(GENDER.replace("selection", 'clearable selection value="male"'))
    expect(text.textContent).toBe("Male")
    root.querySelector<HTMLElement>("[part~=clear]")!.click()
    await ElementFixture.tick()
    expect(host.value).toBe("")
    expect(text.textContent).toBe("Gender")
  })

  it("follows the host's `value` property", async () => {
    const { host, text } = await dropdown(GENDER)
    host.value = "other"
    await ElementFixture.tick()
    expect(text.textContent).toBe("Other")
  })

  it("reverts when the host re-sets the old value in its ui-changed handler", async () => {
    const { host, combobox, rows, text } = await dropdown(GENDER)
    host.value = "male"
    await ElementFixture.tick()
    const changes = record(host, "ui-changed")
    host.addEventListener("ui-changed", () => (host.value = "male"))
    combobox.click()
    await ElementFixture.tick()
    rows()[1]!.click()
    await ElementFixture.tick()
    expect(changes).toEqual([expect.objectContaining({ value: "female" })])
    expect(host.value).toBe("male")
    expect(text.textContent).toBe("Male")
  })

  it("keeps an `options` property set before upgrade", async () => {
    const container = document.createElement("div")
    container.innerHTML = `<ui-late-dropdown selection placeholder="Late"></ui-late-dropdown>`
    const late = container.firstElementChild as Dropdown
    late.options = [{ value: "a", text: "Alpha" }]
    late.value = "a"
    const { UIDropdown } = await import("spell/ui/components/ui-dropdown")
    UIDropdown.define("ui-late-dropdown")
    document.body.append(container)
    await ElementFixture.settle(container)
    expect(parts(late).text.textContent).toBe("Alpha")
    container.remove()
  })
})

////////////////
// ## Forms
////////////////

describe("<ui-dropdown> forms", () => {
  it("submits one entry per value, validates `required`, resets", async () => {
    const form = await ElementFixture.render<HTMLFormElement>(`<form>
      <ui-dropdown multiple selection name="skills" value="a,b" placeholder="Skills">
        <ui-item value="a">A</ui-item><ui-item value="b">B</ui-item><ui-item value="c">C</ui-item>
      </ui-dropdown>
      <ui-dropdown selection name="size" required placeholder="Size"><ui-item value="s">S</ui-item></ui-dropdown>
    </form>`)
    const [skills, size] = form.querySelectorAll<Dropdown>("ui-dropdown")
    expect(new FormData(form).getAll("skills")).toEqual(["a", "b"])
    expect(new FormData(form).has("size")).toBe(false)
    expect(form.checkValidity()).toBe(false)
    expect(size!.matches(":state(invalid)")).toBe(true)
    expect((size as unknown as { validity: ValidityState }).validity.valueMissing).toBe(true)
    size!.value = "s"
    skills!.value = ["c"]
    await ElementFixture.tick()
    expect(form.checkValidity()).toBe(true)
    expect(size!.matches(":state(invalid)")).toBe(false)
    expect([...new FormData(form)]).toEqual([
      ["skills", "c"],
      ["size", "s"]
    ])
    form.reset()
    await ElementFixture.tick()
    expect(new FormData(form).getAll("skills")).toEqual(["a", "b"])
  })

  it("is left out of the form when disabled by a fieldset", async () => {
    const form = await ElementFixture.render<HTMLFormElement>(`<form><fieldset disabled>
      <ui-dropdown selection name="size" value="s" placeholder="Size"><ui-item value="s">S</ui-item></ui-dropdown>
    </fieldset></form>`)
    await ElementFixture.tick()
    const host = form.querySelector<Dropdown>("ui-dropdown")!
    expect(new FormData(form).has("size")).toBe(false)
    expect(parts(host).root.classList.contains("disabled")).toBe(true)
  })
})

////////////////
// ## Tokens from outside
////////////////

describe("<ui-dropdown> tokens from outside", () => {
  /** A selection box's top-left radius, which `--ui-dropdown-radius` drives. */
  function radius(host: Element): string {
    return getComputedStyle(parts(host as Dropdown).root).borderTopLeftRadius
  }

  it("takes a token set on the HOST", async () => {
    const { host } = await dropdown(GENDER.replace("<ui-dropdown", `<ui-dropdown style="--ui-dropdown-radius: 12px"`))
    expect(radius(host)).toBe("12px")
  })

  it("takes a token set on an ANCESTOR", async () => {
    const wrapper = await ElementFixture.render(
      `<section style="--ui-dropdown-radius: 12px"><div>${GENDER}</div></section>`
    )
    expect(radius(wrapper.querySelector("ui-dropdown")!)).toBe("12px")
  })

  it("takes a token set on `:root`", async () => {
    document.documentElement.style.setProperty("--ui-dropdown-radius", "12px")
    onTestFinished(() => {
      document.documentElement.style.removeProperty("--ui-dropdown-radius")
    })
    const { host } = await dropdown(GENDER)
    expect(radius(host)).toBe("12px")
  })

  it("variations:  `floating` swaps the menu shadow for its own token", async () => {
    const shadow = (host: Dropdown) => getComputedStyle(parts(host).menu).boxShadow
    const { host: plain } = await dropdown(
      GENDER.replace("<ui-dropdown", `<ui-dropdown style="--ui-dropdown-menu-shadow: none"`)
    )
    expect(shadow(plain)).toBe("none")
    const { host: floating } = await dropdown(
      GENDER.replace("<ui-dropdown", `<ui-dropdown floating style="--ui-dropdown-menu-shadow: none"`)
    )
    expect(shadow(floating)).not.toBe("none")
    const { host: themed } = await dropdown(
      GENDER.replace("<ui-dropdown", `<ui-dropdown floating style="--ui-dropdown-floating-shadow: none"`)
    )
    expect(shadow(themed)).toBe("none")
  })
})

////////////////
// ## Multiple search
////////////////

describe("<ui-dropdown> multiple search", () => {
  it("hides the placeholder text once a value's chip is shown (it drew over the chip)", async () => {
    const { host } = await dropdown(
      `<ui-dropdown multiple search selection placeholder="Skills" value="a"><ui-item value="a">Ember</ui-item><ui-item value="b">Meteor</ui-item></ui-dropdown>`
    )
    const text = host.shadowRoot!.querySelector<HTMLElement>(".text")!
    expect(getComputedStyle(text).display).toBe("none")
  })
})

////////////////
// ## Menu placement
////////////////

describe("<ui-dropdown> menu placement", () => {
  it("a dropdown below the first screenful, scrolled into view, opens its menu downwards (webkit measured an absolute popover against the origin screenful)", async () => {
    await ElementFixture.render(
      `<div style="height: ${innerHeight + 200}px"></div>${GENDER}<div style="height: 600px"></div>`
    )
    const host = document.querySelector<Dropdown>("ui-dropdown")!
    const { menu } = parts(host)
    // let WebKit's scroll reset pass before scrolling
    await new Promise((resolve) => setTimeout(resolve, WEBKIT_SCROLL_RESET_MS))
    host.scrollIntoView({ block: "center" })
    host.open = true
    await ElementFixture.tick()
    await expect.poll(() => menu.getBoundingClientRect().top - host.getBoundingClientRect().bottom).toBeGreaterThan(-1)
  })

  /**
   * Open `html`'s dropdown with its top `top` px down the window (fixed), its menu's box and the room on each side.
   * - `top` may be a function of the dropdown's height and its menu's natural height, measured first at the top
   */
  async function openedAt(html: string, top: (sizes: { height: number; menuHeight: number }) => number) {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div style="position: fixed; top: 0; left: 20px; width: 200px">${html}</div>`
    )
    const host = wrapper.querySelector<Dropdown>("ui-dropdown")!
    const { menu } = parts(host)
    host.open = true
    await ElementFixture.tick()
    await expect.poll(() => menu.getBoundingClientRect().height).toBeGreaterThan(0)
    const sizes = { height: host.getBoundingClientRect().height, menuHeight: menu.scrollHeight }
    host.open = false
    await ElementFixture.tick()
    wrapper.style.top = `${top(sizes)}px`
    host.open = true
    await ElementFixture.tick()
    const box = () => {
      const [root, list] = [host.getBoundingClientRect(), menu.getBoundingClientRect()]
      return { isBelow: list.top >= root.bottom - 1, roomBelow: innerHeight - root.bottom, roomAbove: root.top, list }
    }
    await expect.poll(() => box().list.height).toBeGreaterThan(0)
    return { host, menu, box, sizes }
  }

  it("opens below whenever its menu fits there, though there's more room above (it opened on the roomier side)", async () => {
    // room for it below, and its 40px gap to the window's bottom, to spare
    const { box } = await openedAt(GENDER, ({ height, menuHeight }) => innerHeight - height - menuHeight - 60)
    expect(box().roomAbove).toBeGreaterThan(box().roomBelow)
    expect(box().isBelow).toBe(true)
  })

  it("opens above when its menu doesn't fit below", async () => {
    const { box } = await openedAt(GENDER, ({ height }) => innerHeight - height - 10)
    expect(box().isBelow).toBe(false)
    expect(box().list.bottom).toBeLessThanOrEqual(box().roomAbove)
  })

  it("too tall for either side:  scrolls, as tall as the room on the side with more room", async () => {
    const items = Array.from({ length: 80 }, (_, index) => `<ui-item value="${index}">Item ${index}</ui-item>`).join("")
    const tall = `<ui-dropdown selection limit="none" placeholder="Many">${items}</ui-dropdown>`
    for (const [share, isBelow] of [
      [0.35, true],
      [0.6, false]
    ] as const) {
      const { box, menu } = await openedAt(tall, () => innerHeight * share)
      const { isBelow: opensBelow, list, roomBelow, roomAbove } = box()
      expect(opensBelow).toBe(isBelow)
      expect(menu.scrollHeight).toBeGreaterThan(menu.clientHeight)
      // its offset by the root (a few px), and 40px to the window's edge
      const spare = isBelow ? roomBelow - list.height : roomAbove - list.height
      expect(spare).toBeGreaterThanOrEqual(40)
      expect(spare).toBeLessThan(56)
    }
  })
  it("filtered while open:  as tall as the rows left, though it opened too tall for either side", async () => {
    const items = Array.from({ length: 80 }, (_, index) => `<ui-item value="${index}">Item ${index}</ui-item>`).join("")
    const tall = `<ui-dropdown search selection limit="none" placeholder="Many">${items}</ui-dropdown>`
    const { host, box, menu } = await openedAt(tall, () => innerHeight * 0.35)
    expect(menu.scrollHeight).toBeGreaterThan(menu.clientHeight)
    await userEvent.type(parts(host).combobox, "Item 79")
    await ElementFixture.tick()
    const row = () => menu.querySelector<HTMLElement>("[role=option]")!.getBoundingClientRect().height
    await expect.poll(() => menu.querySelectorAll("[role=option]").length).toBe(1)
    // its one row, and its border:  not the half-window the roomier side's try holds it to
    await expect.poll(() => box().list.height).toBeLessThan(row() + 8)
  })
})

////////////////
// ## Compact
////////////////

describe("<ui-dropdown> compact", () => {
  const box = (host: Element) => host.shadowRoot!.querySelector<HTMLElement>(".ui.dropdown")!

  it.each(["selection", "search selection"])(
    "a %s is as tall as a compact input, in whole pixels, its text the usual size and no minimum width",
    async (kind) => {
      const items = `<ui-item value="a">Alpha</ui-item><ui-item value="b">Beta</ui-item>`
      const compact = box(
        (await dropdown(`<ui-dropdown ${kind} padding="compact" placeholder="Pick">${items}</ui-dropdown>`)).host
      )
      const usual = box((await dropdown(`<ui-dropdown ${kind} placeholder="Pick">${items}</ui-dropdown>`)).host)
      const input = await ElementFixture.render(`<ui-input compact aria-label="Search"></ui-input>`)
      const inputHeight = input.shadowRoot!.querySelector("[part~=control]")!.getBoundingClientRect().height
      expect(compact.getBoundingClientRect().height).toBe(inputHeight)
      expect(Number.isInteger(inputHeight)).toBe(true)
      expect(compact.getBoundingClientRect().height).toBeLessThan(usual.getBoundingClientRect().height)
      expect(getComputedStyle(compact).fontSize).toBe(getComputedStyle(usual).fontSize)
      expect(getComputedStyle(compact).minWidth).toBe("0px")
    }
  )

  it("stretched taller in an input's action slot, keeps its icon mid-box with its text", async () => {
    const host = await ElementFixture.render(`<ui-input placeholder="Search..." aria-label="Search">
      <ui-dropdown slot="action" selection padding="compact" value="b" aria-label="Search in">
        <ui-item value="a">All</ui-item><ui-item value="b">Articles</ui-item>
      </ui-dropdown>
    </ui-input>`)
    await ElementFixture.tick()
    const shadow = host.querySelector("ui-dropdown")!.shadowRoot!
    const middle = (selector: string) => {
      const rect = shadow.querySelector(selector)!.getBoundingClientRect()
      return rect.top + rect.height / 2
    }
    // the input's 40px, past its own compact 32px
    expect(box(host.querySelector("ui-dropdown")!).getBoundingClientRect().height).toBe(40)
    expect(middle(".dropdown.icon")).toBeCloseTo(middle(".ui.dropdown"), 0)
    expect(middle(".text")).toBeCloseTo(middle(".ui.dropdown"), 0)
  })

  it("keeps its menu's items as tall as a usual dropdown's", async () => {
    const items = `<ui-item value="a">Alpha</ui-item>`
    const item = async (attrs: string) => {
      const { combobox, rows } = await dropdown(
        `<ui-dropdown selection ${attrs} placeholder="Pick">${items}</ui-dropdown>`
      )
      combobox.click()
      await ElementFixture.tick()
      return rows()[0]!.getBoundingClientRect().height
    }
    expect(await item(`padding="compact"`)).toBe(await item(""))
  })
})

////////////////
// ## Accessibility
////////////////

describe("<ui-dropdown> accessibility", () => {
  it.each(Object.keys(EXAMPLES))("axe passes on %s", async (path) => {
    const root = await ElementFixture.render(EXAMPLES[path]!)
    await ElementFixture.tick()
    await expectAccessible(root)
  })
})

////////////////
// ## Invoker commands
////////////////

describe("<ui-dropdown> invoker commands", () => {
  const NATIVE = "commandForElement" in HTMLButtonElement.prototype

  /** Render a dropdown `d` with `attrs`, and buttons that command it. */
  async function commanded(attrs = "") {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div><ui-dropdown id="d" selection ${attrs}>
         <ui-item value="a">Alpha</ui-item><ui-item value="b">Beta</ui-item></ui-dropdown>
       <button id="show" commandfor="d" command="--show">Show</button>
       <button id="flip" commandfor="d" command="--toggle">Flip</button>
       <button id="hide" commandfor="d" command="--close">Hide</button></div>`
    )
    const host = wrapper.querySelector<Dropdown>("ui-dropdown")!
    await ElementFixture.tick()
    return { wrapper, host, ...parts(host) }
  }

  it.skipIf(!NATIVE)("native buttons:  --show opens the menu (a cancelable ui-opening) and focuses it", async () => {
    const { host, wrapper, menu, combobox } = await commanded()
    const opens = record(host, "ui-opening")
    wrapper.querySelector<HTMLButtonElement>("#show")!.click()
    await ElementFixture.tick()
    expect(opens).toHaveLength(1)
    expect(host.open).toBe(true)
    expect(menu.matches(":popover-open")).toBe(true)
    expect(host.shadowRoot!.activeElement).toBe(combobox)
  })

  it.skipIf(!NATIVE)("native buttons:  --close closes, --toggle flips, a veto keeps it", async () => {
    const { host, wrapper } = await commanded()
    const press = (id: string) => wrapper.querySelector<HTMLButtonElement>(`#${id}`)!.click()
    const closes = record(host, "ui-closing")
    press("show")
    await ElementFixture.tick()
    expect(host.open).toBe(true)
    press("hide")
    await ElementFixture.tick()
    expect(host.open).toBe(false)
    expect(closes).toHaveLength(1)
    press("flip")
    await ElementFixture.tick()
    expect(host.open).toBe(true)
    host.addEventListener("ui-closing", (event) => event.preventDefault())
    press("flip")
    await ElementFixture.tick()
    expect(host.open).toBe(true)
  })

  it.skipIf(!NATIVE)(
    "a REAL click on --toggle closes an open menu (the blur it causes doesn't close + reopen)",
    async () => {
      const { host, wrapper } = await commanded()
      await userEvent.click(wrapper.querySelector("#show")!)
      await ElementFixture.tick()
      expect(host.open).toBe(true)
      await userEvent.click(wrapper.querySelector("#flip")!)
      await ElementFixture.tick()
      expect(host.open).toBe(false)
      await userEvent.click(wrapper.querySelector("#flip")!)
      await ElementFixture.tick()
      expect(host.open).toBe(true)
    }
  )

  it.skipIf(!NATIVE)("a disabled or read-only dropdown ignores commands", async () => {
    for (const attrs of ["disabled", "readonly"]) {
      const { host, wrapper } = await commanded(attrs)
      const opens = record(host, "ui-opening")
      wrapper.querySelector<HTMLButtonElement>("#show")!.click()
      wrapper.querySelector<HTMLButtonElement>("#flip")!.click()
      await ElementFixture.tick()
      expect(host.open).toBe(false)
      expect(opens).toHaveLength(0)
    }
  })

  it("the `Invoker.run()` fallback of a <ui-button> (no native invokers) opens it;  a plain event closes it", async () => {
    await UI.load()
    const supports = UI.browser.supports
    const was = supports.invokers
    supports.invokers = false
    try {
      await import("spell/ui/components/ui-button")
      const wrapper = await ElementFixture.render<HTMLElement>(
        `<div><ui-dropdown id="d" selection><ui-item value="a">Alpha</ui-item></ui-dropdown>
         <ui-button id="flip" commandfor="d" command="--toggle">Flip</ui-button></div>`
      )
      const host = wrapper.querySelector<Dropdown>("ui-dropdown")!
      await ElementFixture.tick()
      const flip = wrapper.querySelector<HTMLElement>("#flip")!.shadowRoot!.querySelector<HTMLButtonElement>("button")!
      flip.click()
      await ElementFixture.tick()
      expect(host.open).toBe(true)
      host.dispatchEvent(Object.assign(new Event("command", { cancelable: true }), { command: "--close" }))
      await ElementFixture.tick()
      expect(host.open).toBe(false)
    } finally {
      supports.invokers = was
    }
  })
})

////////////////
// ## Direction
////////////////

describe("<ui-dropdown> direction", () => {
  it("`direction` takes both ways at once:  `up left`", async () => {
    const { root, menu } = await dropdown(`<ui-dropdown selection direction="up left"></ui-dropdown>`)
    expect([root.classList.contains("upward"), menu.classList.contains("left")]).toEqual([true, true])
  })
})
