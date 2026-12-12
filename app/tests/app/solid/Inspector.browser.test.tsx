import { afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test"
import { flush } from "solid-js"
import { render } from "@solidjs/web"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { Viewport } from "spell/test-helpers/Viewport"
import { SP } from "spell/parser/spell"
import { PropertyLayouts } from "spell/ui/property"
import { editorPrefs } from "spell/app/app/editorPrefs"
import { Inspector, InspectorColumn, InspectorPane, isThing, itemsOf, uiReady } from "spell/app/app/solid"

/**
 * The Inspector (`Inspector.tsx`):  what a part of the app is, inspecting it, and the column that shows it.
 * - In the browser:  Solid's client build, so `flush()` before asserting.
 */

/** Undo for each test:  unmount, close the Inspector. */
const cleanups: (() => void)[] = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
  Inspector.close()
  flush()
})

// the Inspector's views load the first time it opens (`Inspector.views`):  in before any test draws them
beforeAll(() => Inspector.views.load())

describe("Inspector.partFor()", () => {
  test("a Spell UI element:  itself, with its tag's attributes", async () => {
    const button = await inArea(`<ui-button color="primary">Go</ui-button>`)
    const part = Inspector.partFor(button.querySelector("ui-button")!)
    expect(part && { value: part.value.constructor.name, schema: part.schema, label: part.label }).toEqual({
      value: button.querySelector("ui-button")!.constructor.name,
      schema: "ui-button",
      label: '<ui-button "Go" />'
    })
  })

  test("anything else:  nothing to inspect", async () => {
    const area = await inArea(`<p>words</p>`)
    expect(Inspector.partFor(area.querySelector("p")!)).toBeUndefined()
  })
})

describe("Inspector.rowWordsFor() (epic `spell-main` I13)", () => {
  test("a Spell UI element:  its tag, then which one, quoted", async () => {
    const area = await inArea(`<ui-app-menu></ui-app-menu><ui-button label="Notices"></ui-button>`)
    expect(Inspector.rowWordsFor(area.querySelector("ui-app-menu")!)).toMatchObject({
      label: "ui-app-menu",
      which: "",
      tag: "<ui-app-menu />"
    })
    expect(Inspector.rowWordsFor(area.querySelector("ui-button")!)).toMatchObject({
      label: "ui-button",
      which: '"Notices"'
    })
  })
})

describe("inspecting", () => {
  test("a click in the app selects the control under it, and never reaches the app", async () => {
    const area = await inArea(`<ui-button>Go</ui-button>`)
    let pressed = 0
    area.querySelector("ui-button")!.addEventListener("click", () => pressed++)
    cleanups.push(Inspector.watch(area))
    Inspector.toggle()
    flush()
    expect(Inspector.isInspecting).toBe(true)

    area.querySelector("ui-button")!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    flush()
    expect(Inspector.selected?.label).toBe('<ui-button "Go" />')
    expect(pressed).toBe(0)
    // selected:  the app has its clicks back
    expect(Inspector.isInspecting).toBe(false)
  })

  test("the hover ring is the part's own (epic `debut` P32);  once selected, marching ants on <body>", async () => {
    const area = await inArea(`<div class="part" style="width: 80px; height: 40px"><ui-button>Go</ui-button></div>`)
    const button = area.querySelector("ui-button")!
    // a box of its own to ring:  a Spell UI host is `display: contents` by default
    button.setAttribute("style", "display: inline-block")
    cleanups.push(Inspector.watch(area))
    Inspector.toggle()
    flush()
    button.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, composed: true }))
    expect(button.hasAttribute("data-inspect-hover")).toBe(true)
    const ring = getComputedStyle(button, "::after")
    expect({ position: ring.position, anchor: ring.positionAnchor, pointerEvents: ring.pointerEvents }).toEqual({
      position: "fixed",
      anchor: "--inspect-hover",
      pointerEvents: "none"
    })
    // 3px outside it, all round
    expect(parseFloat(ring.width)).toBeCloseTo(button.getBoundingClientRect().width + 6, 0)

    button.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    flush()
    // the ants:  a box on <body>, blending with the whole page, so they invert what's under them
    const ants = document.querySelector<HTMLElement>("body > .InspectorSelected")!
    expect(ants.hidden).toBe(false)
    expect(getComputedStyle(ants).mixBlendMode).toBe("difference")
    // clear of what the part draws:  8px out all round, its corners the part's, that much further out
    expect(parseFloat(ants.style.width)).toBeCloseTo(button.getBoundingClientRect().width + 16, 0)
    expect(parseFloat(ants.style.borderRadius)).toBeGreaterThanOrEqual(9)
  })

  test("a click whose own handler selects keeps it;  a plain click still lets go (epic `language` I207)", async () => {
    const area = await inArea(`<ui-button>Inspect</ui-button><ui-button>Other</ui-button>`)
    cleanups.push(Inspector.watch(area))
    const [inspect, other] = area.querySelectorAll("ui-button")
    Inspector.select(other)
    flush()
    // an app's button whose Spell says `inspect the plant`
    inspect!.addEventListener("click", () => Inspector.select(inspect))
    inspect!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    flush()
    expect(Inspector.selected?.element).toBe(inspect)
    other!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    flush()
    expect(Inspector.allSelected).toEqual([])
  })

  test("Inspect app's help shows while inspecting, until the first select;  never again after", async () => {
    const area = await inArea(`<ui-button>Go</ui-button>`)
    cleanups.push(Inspector.watch(area))
    const helpSeen = localStorage.getItem("spellEditor:inspector:helpSeen")
    cleanups.push(() =>
      helpSeen === null
        ? localStorage.removeItem("spellEditor:inspector:helpSeen")
        : localStorage.setItem("spellEditor:inspector:helpSeen", helpSeen)
    )
    Inspector.toggle()
    flush()
    expect(Inspector.isInspecting).toBe(true)
    area.querySelector("ui-button")!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    flush()
    expect(Inspector.isHelpShown).toBe(false)
    // inspecting again:  seen, so it stays away
    Inspector.startInspecting()
    flush()
    expect(Inspector.isInspecting).toBe(true)
    expect(Inspector.isHelpShown).toBe(false)
  })

  test("the column shows what's selected, in a property editor", async () => {
    const area = await inArea(`<ui-input value="hi"></ui-input>`)
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.select(area.querySelector("ui-input")!)
    flush()
    await ElementFixture.settle(host)
    const editor = host.querySelector<HTMLElement & { schema: unknown }>(".Inspector ui-property-editor")!
    expect(editor.schema).toBe("ui-input")
    expect(host.querySelector(".InspectorCard .InspectorTrail")!.textContent!.trim()).toBe("<ui-input />")
  })

  test("several selected:  each ringed, the card names how many, what they share shows, and ✕ lets go of all", async () => {
    const area = await inArea(`<ui-input value="one"></ui-input><ui-input value="two"></ui-input>`)
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.stopInspecting()
    const inputs = [...area.querySelectorAll("ui-input")]
    Inspector.selectAll(inputs)
    // the card waits for the tag's layout file, the first time (T97)
    await PropertyLayouts.load("ui-input")
    flush()
    await ElementFixture.settle(host)
    expect(Inspector.allSelected.length).toBe(2)
    expect(document.querySelectorAll("body > .InspectorSelected:not([hidden])").length).toBe(2)
    expect(host.querySelector(".InspectorPartTagText")!.textContent).toBe("2 ui-inputs")
    expect(host.querySelector("ui-property[name=value][mixed]")).not.toBeNull()
    Inspector.letGo()
    flush()
    expect(Inspector.allSelected.length).toBe(0)
    expect(document.querySelectorAll("body > .InspectorSelected:not([hidden])").length).toBe(0)
  })

  test("a click among several follows a list's rule:  ⌘ adds and takes away, Shift a range from the last clicked", async () => {
    const area = await inArea(`<ui-button>A</ui-button><ui-button>B</ui-button><ui-button>C</ui-button>`)
    Inspector.toggle()
    const items: Element[] = [...area.querySelectorAll("ui-button")]
    const [a, b, c] = items as [Element, Element, Element]
    const keys = { shiftKey: false, metaKey: false, ctrlKey: false }
    Inspector.clicked(a, items, keys)
    flush()
    Inspector.clicked(c, items, { ...keys, metaKey: true })
    flush()
    expect(Inspector.allSelected.map((part) => part.element)).toEqual([a, c])
    Inspector.clicked(a, items, { ...keys, metaKey: true })
    flush()
    expect(Inspector.allSelected.map((part) => part.element)).toEqual([c])
    Inspector.clicked(b, items, { ...keys, shiftKey: true })
    flush()
    // the pivot:  ⌘ moved it to c, and taking a away left it
    expect(Inspector.allSelected.map((part) => part.element)).toEqual([b, c])
    // not in a list, Shift toggles
    Inspector.clicked(a, undefined, { ...keys, shiftKey: true })
    flush()
    expect(Inspector.allSelected.map((part) => part.element)).toEqual([b, c, a])
  })

  test("Esc lets go of what's selected, the pill has no ✕ (I79);  Esc in a field doesn't (I92)", async () => {
    const area = await inArea(`<ui-input value="hi"></ui-input>`)
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.stopInspecting()
    Inspector.select(area.querySelector("ui-input")!)
    flush()
    await ElementFixture.settle(host)
    expect(host.querySelector(".InspectorCard .InspectorLetGo")).toBeNull()
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    flush()
    expect(Inspector.selected).toBeUndefined()
    // nothing selected:  the tip, and the inspect button in the card's header (I60;  kept, T78)
    expect(host.querySelector(".InspectorTip")).not.toBeNull()
    expect(host.querySelector('.InspectorCard [slot="actions"] .InspectAppButton')).not.toBeNull()
    // the top bar's look:  Spell UI's circular item, in a header's segmented menu of its own (T91)
    expect(
      host.querySelector('.InspectorCard ui-menu.InspectAppMenu > ui-item.InspectAppButton[appearance="circular"]')
    ).not.toBeNull()

    Inspector.select(area.querySelector("ui-input")!)
    flush()
    const field = document.createElement("input")
    document.body.append(field)
    cleanups.push(() => field.remove())
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }))
    flush()
    expect(Inspector.selected).toBeDefined()
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    flush()
    expect(Inspector.selected).toBeUndefined()
  })
})

describe("the properties card", () => {
  test("a Spell UI element's fields in sections, a group each, in the groups' order;  its words head Content", async () => {
    const area = await inArea(`<ui-button>Go</ui-button>`)
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.select(area.querySelector("ui-button")!)
    // the card waits for the tag's layout file, the first time (T97)
    await PropertyLayouts.load("ui-button")
    flush()
    await ElementFixture.settle(host)
    const sections = [...host.querySelectorAll(".InspectorMain ui-property-group")]
    const labels = sections.map((section) => section.getAttribute("label"))
    expect(labels.slice(0, 4)).toEqual(["Name", "Content", "Appearance", "Layout"])
    const content = sections[1]!
    expect(content.querySelector("ui-property")!.getAttribute("name")).toBe("textContent")
    expect([...sections[2]!.querySelectorAll(":scope > ui-property")].map((p) => p.getAttribute("name"))).toContain(
      "color"
    )
  })
})

describe("the parts tree and events", () => {
  test("lists the app's parts, nested, looking through what isn't one;  a row selects its part", async () => {
    const area = await inArea(`<ui-segment><div><ui-button>Go</ui-button></div></ui-segment><p>words</p>`)
    cleanups.push(Inspector.watch(area))
    expect(Inspector.partsIn(area).map((row) => [row.element.localName, row.depth])).toEqual([
      ["ui-segment", 0],
      ["ui-button", 1]
    ])
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    flush()
    await ElementFixture.settle(host)
    const rows = [...host.querySelectorAll<HTMLElement>(".InspectorTree ui-tree-item")]
    expect(rows.map((row) => row.getAttribute("label"))).toEqual(["ui-segment", "ui-button"])
    expect(rows.map((row) => row.title)).toEqual(["<ui-segment />", '<ui-button "Go" />'])
    expect(rows[1]!.getAttribute("icon")).toBe("hand point up outline")
    rows[1]!.click()
    flush()
    expect(Inspector.selected?.element).toBe(area.querySelector("ui-button"))
  })

  test("a part with parts inside folds and unfolds;  a Spell UI element says which it is", async () => {
    const area = await inArea(`<ui-segment><ui-button name="go">Go</ui-button></ui-segment><ui-button>Stop</ui-button>`)
    cleanups.push(Inspector.watch(area))
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    flush()
    await ElementFixture.settle(host)
    const labels = () =>
      [...host.querySelectorAll<HTMLElement>(".InspectorTree ui-tree-item")]
        .filter((row) => row.checkVisibility())
        .map((row) => row.getAttribute("label"))
    const toggle = () =>
      host.querySelector(".InspectorTree ui-tree-item")!.shadowRoot!.querySelector<HTMLElement>('[part~="toggle"]')!
    expect(labels()).toEqual(["ui-segment", "ui-button", "ui-button"])
    toggle().click()
    flush()
    await ElementFixture.settle(host)
    expect(labels()).toEqual(["ui-segment", "ui-button"])
    toggle().click()
    flush()
    await ElementFixture.settle(host)
    expect(labels()).toHaveLength(3)
  })

  test("what's selected is selected again once the app is drawn afresh", async () => {
    const area = await inArea(`<ui-segment></ui-segment><ui-button>Go</ui-button>`)
    cleanups.push(Inspector.watch(area))
    Inspector.select(area.querySelector("ui-button")!)
    // the app drawn afresh:  new elements, the same parts
    area.innerHTML = `<ui-segment></ui-segment><ui-button>Go</ui-button>`
    await ElementFixture.settle(area)
    Inspector.restoreSelection(Inspector.partsIn(area))
    flush()
    expect(Inspector.selected?.element).toBe(area.querySelector("ui-button"))
  })

  test("a part's events:  what it handles;  one added where it has no place in the program, nothing", async () => {
    const area = await inArea(`<ui-button>Go</ui-button>`)
    cleanups.push(Inspector.watch(area))
    const button = area.querySelector("ui-button")!
    // Solid's delegated handler, as `onClick` leaves it
    Object.assign(button, { _$click: () => {}, _$clickData: 1 })
    expect(Inspector.eventsOf(button)).toEqual(["click"])
    // its code is written in its place in the program (`eventsInCode.test.ts`):  this button has none
    Inspector.addEvent(button, "mousedown")
    flush()
    expect(Inspector.eventsOf(button)).toEqual(["click"])
  })
})

describe("the Code card (epic `debut` P28;  epic `editor`, Events In Code;  a card of its own again, I109)", () => {
  test("a Spell UI element's events are the Code card's, under its properties:  `on click`, with the code it was written with", async () => {
    const area = await inArea(`<ui-segment></ui-segment><ui-button>Go</ui-button>`)
    cleanups.push(Inspector.watch(area))
    const button = area.querySelector("ui-button")!
    Object.assign(button, { _$$click: () => {}, _$$clickData: 1 })
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.select(button)
    flush()
    await ElementFixture.settle(host)
    const card = host.querySelector(".InspectorCard[data-panel=code]")!
    expect(card.getAttribute("label")).toBe("Code")
    // right under what's selected
    expect([...host.querySelectorAll(".InspectorCard")].map((each) => (each as HTMLElement).dataset.panel)).toEqual([
      "properties",
      "code",
      "views"
    ])
    expect([...card.querySelectorAll(".InspectorEventWords")].map((words) => words.textContent)).toEqual(["on click"])
    expect(card.querySelector(".InspectorEvent ui-icon")!.getAttribute("name")).toBe("bolt")
    // its header:  Add Event, an icon and its words (T79);  Add Action goes to the view drawing it (I197), and none does
    const addEvent = card.querySelector('ui-dropdown.InspectorAddEvent[slot="right"]')!
    expect(addEvent.querySelector(".InspectorAddWords")!.textContent).toBe("Add Event")
    expect(addEvent.querySelector('[slot="trigger"] ui-icon')!.getAttribute("name")).toBe("bolt")
    expect(card.querySelector(".InspectorAddAction")).toBeNull()
  })

  test("a Spell UI element in a view's drawing:  Add Action beside Add Event, for that view (I197);  the empty card names both", async () => {
    /** A stand-in for a drawn spell view. */
    class Board {}
    const board = new Board()
    const area = await inArea(`<test-board></test-board>`)
    cleanups.push(Inspector.watch(area))
    const view = area.querySelector("test-board")!
    Object.assign(view, { component: { currentThing: board } })
    // its drawing, in its shadow root, as a view's is
    view.attachShadow({ mode: "open" }).innerHTML = `<ui-segment></ui-segment>`
    const segment = view.shadowRoot!.querySelector("ui-segment")!
    expect(Inspector.actionHomeOf(segment)).toBe(board)
    expect(Inspector.actionHomeOf(view)).toBe(board)
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.select(segment)
    flush()
    await ElementFixture.settle(host)
    const card = host.querySelector(".InspectorCard[data-panel=code]")!
    const addAction = card.querySelector('ui-button.InspectorAddAction[slot="right"]')!
    expect(addAction.getAttribute("icon")).toBe("fa7-free:circle-play")
    expect(addAction.querySelector(".InspectorAddWords")!.textContent).toBe("Add Action")
    expect(card.querySelector(".InspectorTip")!.textContent).toBe("No code yet.\nAdd Event or Add Action to start.")
  })

  test("the header (T95):  what's selected a file bar's tab, chosen, with its icon;  Spell UI docs before Inspect app, one tab for all;  the ✕ a panel's", async () => {
    class Board {}
    const area = await inArea(`<test-board></test-board><ui-segment></ui-segment>`)
    cleanups.push(Inspector.watch(area))
    const view = area.querySelector("test-board")!
    Object.assign(view, { component: { currentThing: new Board() } })
    const segment = area.querySelector("ui-segment")!
    expect(Inspector.spellUITagOf(segment)).toBe("ui-segment")
    expect(Inspector.spellUITagOf(view)).toBeUndefined()
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.select(segment)
    flush()
    await ElementFixture.settle(host)
    const tab = host.querySelector(
      'ui-menu.InspectorTrail[appearance="segmented link header"] > ui-item.InspectorPartTag'
    )!
    expect(tab.hasAttribute("selected")).toBe(true)
    expect(tab.getAttribute("icon")).toBeTruthy()
    const buttons = [...host.querySelectorAll(".InspectorCard ui-menu.InspectAppMenu > ui-item")]
    expect(buttons.map((button) => button.classList[0])).toEqual(["SpellUIDocsButton", "InspectAppButton"])
    expect(buttons[0]!.getAttribute("appearance")).toBe("circular")
    expect(buttons[0]!.getAttribute("title")).toBe("Spell UI docs for <ui-segment>")
    const open = vi.spyOn(window, "open").mockReturnValue(null)
    cleanups.push(() => open.mockRestore())
    ;(buttons[0] as HTMLElement).click()
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/components\/ui\/segment$/), "spell-ui-docs")
    expect(host.querySelector(".InspectorCard")!.shadowRoot!.querySelector("[part~=close]")).not.toBeNull()
    // a program's own view:  no docs
    Inspector.select(view)
    flush()
    await ElementFixture.settle(host)
    expect(host.querySelector(".SpellUIDocsButton")).toBeNull()
  })

  test("a drawn thing's events by its own words;  an ability with no condition, a hand and its words alone", async () => {
    /** A stand-in for a drawn spell type:  an event, and an ability with no condition (fallback:  its methods). */
    class Card {
      onClick() {}
      whenCardDroppedOn() {}
    }
    const area = await inArea(`<test-card></test-card>`)
    cleanups.push(Inspector.watch(area))
    const element = area.querySelector("test-card")!
    Object.assign(element, { component: { currentThing: new Card() } })
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.select(element)
    flush()
    await ElementFixture.settle(host)
    const rows = () =>
      [...host.querySelectorAll("[data-panel=code] .InspectorEventWords")].map((words) => words.textContent)
    expect(rows()).toEqual(["on click", "when card dropped on"])
    // no code known, and no place in a program:  no box
    expect(host.querySelectorAll("[data-panel=code] .InspectorEvent :is(.InspectorCode, .CodeSlice)")).toHaveLength(0)
  })

  test("All Cards:  its type's events and actions are the one Code card, with Add Event and Add Action;  no cards of their own (I389)", async () => {
    /** A stand-in for a drawn spell type, a thing as the runtime's are (a `schema` symbol on its class). */
    class Card {
      onClick() {}
      whenCardDroppedOn() {}
      toJSON() {
        return { $type: "Card" }
      }
    }
    Object.defineProperty(Card, Symbol("schema"), { value: {} })
    const area = await inArea(`<test-card></test-card>`)
    cleanups.push(Inspector.watch(area))
    const element = area.querySelector("test-card")!
    const card = new Card()
    Object.assign(element, { component: { currentThing: card } })
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    Inspector.select(element)
    Inspector.setScope({ value: card }, "all")
    cleanups.push(() => Inspector.setScope({ value: card }, "this"))
    flush()
    await ElementFixture.settle(host)
    expect(Inspector.typeEdited).toBe(card)
    // what's selected, its Code card, then Views:  no Events, Actions or Tests card
    expect([...host.querySelectorAll<HTMLElement>(".InspectorCard")].map((one) => one.dataset.panel)).toEqual([
      "properties",
      "code",
      "views"
    ])
    const code = host.querySelector(".InspectorCard[data-panel=code]")!
    expect([...code.querySelectorAll(".InspectorEventWords")].map((words) => words.textContent)).toEqual([
      "on click",
      "when card dropped on"
    ])
    expect(code.querySelectorAll(":is(.InspectorAddEvent, .InspectorAddAction)")).toHaveLength(2)
    // no tests written for it (no program here):  no Tests band
    expect(code.querySelector(".InspectorTests")).toBeNull()
  })

  test("nothing selected:  the Code card's bar alone, folded for good (T69)", async () => {
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    flush()
    const card = host.querySelector<HTMLElement>(".InspectorCard[data-panel=code]")!
    expect(card.classList.contains("locked")).toBe(true)
    expect(card.classList.contains("folded")).toBe(true)
    // no chevron to unfold it, no body, no "+"
    expect(card.hasAttribute("collapsible")).toBe(false)
    expect(card.querySelector(".InspectorSection")).toBeNull()
    expect(card.querySelector(".InspectorAddEvent")).toBeNull()
  })
})

describe("the cards", () => {
  test("a card folds, and has no ✕ of its own (T78);  the top card's Close hides the column (I186), which opens again with every card", async () => {
    const host = await mount(() => <InspectorColumn />)
    Inspector.toggle()
    flush()
    const titles = () => [...host.querySelectorAll(".InspectorCard")].map((card) => card.classList.contains("folded"))
    // three cards, nothing selected:  the Code card's bar alone (T69);  the Events card is gone, its events a band of
    // the properties card (epic `debut` P28)
    expect(titles()).toEqual([false, true, false])
    expect(host.querySelector('.InspectorCard[data-panel="events"]')).toBeNull()
    Inspector.toggleFolded("views")
    flush()
    expect(titles()).toEqual([false, true, true])
    // no card is hidden on its own:  the one ✕ is the top card's Close, right of Inspect app, which hides the column (I186);
    // the panel's own, last in its bar, as the file bar's is (T95, T145)
    const closes = [...host.querySelectorAll(".InspectorCard")].flatMap((card) => [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>("[part~=close]")
    ])
    expect(closes).toHaveLength(1)
    expect(closes[0]!.getRootNode()).toBe(host.querySelector('.InspectorCard[data-panel="properties"]')!.shadowRoot)
    // closed by it, then opened again:  every card, the folded one still folded
    closes[0]!.click()
    flush()
    expect(Inspector.isOpen).toBe(false)
    expect(host.querySelector(".InspectorCard")).toBeNull()
    Inspector.toggle()
    flush()
    expect(titles()).toEqual([false, true, true])
    // View › Inspector too
    Inspector.showOrHide()
    flush()
    expect(Inspector.isOpen).toBe(false)
    Inspector.showOrHide()
    flush()
    expect(titles()).toEqual([false, true, true])
    // as it was, for the other tests
    Inspector.toggleFolded("views")
    flush()
  })
})

describe("the cards' heights (I140)", () => {
  test("a card is as tall as what it shows:  no room left under it", async () => {
    const host = await mount(() => <InspectorColumn />)
    // the page's class:  the cards' look and layout are the editor page's (`Inspector.css`)
    host.className = "SpellPage"
    Inspector.toggle()
    flush()
    // as tall as the editor's column
    host.querySelector<HTMLElement>(".InspectorColumn")!.style.height = "900px"
    await ElementFixture.settle(host)
    const pane = (panel: string) => host.querySelector(`.InspectorCard[data-panel=${panel}]`)!.parentElement!
    const properties = host.querySelector<HTMLElement>(".InspectorCard[data-panel=properties]")!
    const section = properties.querySelector<HTMLElement>(".InspectorSection")!
    // the tip's card ends where its tip does, though its share of the column is more
    expect(
      Math.abs(pane("properties").getBoundingClientRect().bottom - section.getBoundingClientRect().bottom)
    ).toBeLessThan(1)
    expect(section.scrollHeight - section.clientHeight).toBeLessThan(2)
    expect(pane("properties").getBoundingClientRect().height).toBeLessThan(300)
    // the Code card its bar:  the room left goes to Views
    expect(pane("code").getBoundingClientRect().height).toBeLessThanOrEqual(41)
  })

  test("the last open card reaches the column's bottom (I165);  Views folded, the card above it does", async () => {
    const host = await mount(() => <InspectorColumn />)
    host.className = "SpellPage"
    Inspector.toggle()
    flush()
    host.querySelector<HTMLElement>(".InspectorColumn")!.style.height = "900px"
    await ElementFixture.settle(host)
    const split = host.querySelector<HTMLElement>(".InspectorSplit")!
    const bottom = (element: Element) => element.getBoundingClientRect().bottom
    const pane = (panel: string) => host.querySelector(`.InspectorCard[data-panel=${panel}]`)!.parentElement!
    // Views shows only its tree's few rows, and still ends where the column does
    expect(Math.abs(bottom(pane("views")) - bottom(split))).toBeLessThan(1)
    // folded, its bar ends the column, and Properties, the last open card, reaches down to the Code card's bar
    Inspector.toggleFolded("views")
    flush()
    await ElementFixture.settle(host)
    expect(Math.abs(bottom(pane("views")) - bottom(split))).toBeLessThan(1)
    expect(pane("views").getBoundingClientRect().height).toBeLessThanOrEqual(41)
    expect(pane("properties").getBoundingClientRect().height).toBeGreaterThan(600)
    // as it was, for the other tests
    Inspector.toggleFolded("views")
    flush()
  })

  test("the last open card reaches the column's bottom whatever sizes were remembered, after a drag and a fold (I228)", async () => {
    // sizes kept in px, as an older editor kept a drag:  each card held at a height, the room under them empty
    const sizesKey = "spellEditor-inspectorCards-properties,code-folded,views-nothingSelected"
    editorPrefs.set(sizesKey, "200px,40px,300px")
    cleanups.push(() => editorPrefs.forget(sizesKey))
    const host = await mount(() => <InspectorColumn />)
    host.className = "SpellPage"
    Inspector.toggle()
    flush()
    const column = host.querySelector<HTMLElement>(".InspectorColumn")!
    column.style.height = "900px"
    await ElementFixture.settle(host)
    const split = host.querySelector<HTMLElement>(".InspectorSplit")!
    const bottom = (element: Element) => element.getBoundingClientRect().bottom
    const pane = (panel: string) => host.querySelector(`.InspectorCard[data-panel=${panel}]`)!.parentElement!
    const reachesBottom = () => expect(Math.abs(bottom(pane("views")) - bottom(split))).toBeLessThan(1)
    reachesBottom()
    // at any height
    for (const height of ["600px", "1300px"]) {
      column.style.height = height
      await ElementFixture.settle(host)
      reachesBottom()
    }
    // the bar above Views moved (the arrow keys move it as a drag does, and keep the sizes it ends at)
    const bars = split.shadowRoot!.querySelectorAll<HTMLElement>("[part~=bar]")
    bars[bars.length - 1].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", shiftKey: true, bubbles: true }))
    flush()
    await ElementFixture.settle(host)
    reachesBottom()
    // Properties folded and unfolded
    Inspector.toggleFolded("properties")
    flush()
    await ElementFixture.settle(host)
    reachesBottom()
    Inspector.toggleFolded("properties")
    flush()
    await ElementFixture.settle(host)
    reachesBottom()
  })
})

describe("the phone's sheet", () => {
  test("at phone width, a selection puts the Inspector up as a sheet;  Close puts it away, the part still selected", async () => {
    const area = await inArea(`<ui-button>Go</ui-button>`)
    cleanups.push(Inspector.watch(area))
    const host = await mount(() => <InspectorPane />)
    await Viewport.resize(390, 844)
    const sheet = host.querySelector<HTMLElement>(".InspectorPane")!
    // the crosshairs:  open, inspecting, the sheet still down so the whole app can be selected from
    Inspector.toggle()
    flush()
    expect(getComputedStyle(sheet).display).toBe("none")

    area.querySelector("ui-button")!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    flush()
    await ElementFixture.settle(host)
    expect(Inspector.isSheetUp).toBe(true)
    const style = getComputedStyle(sheet)
    expect({
      display: style.display,
      position: style.position,
      bottom: style.bottom,
      width: sheet.offsetWidth
    }).toEqual({ display: "flex", position: "fixed", bottom: "0px", width: 390 })
    expect(host.querySelector(".InspectorCard .InspectorTrail")!.textContent!.trim()).toBe('<ui-button "Go" />')

    host.querySelector<HTMLElement>(".InspectorSheetClose")!.click()
    flush()
    expect(Inspector.isSheetUp).toBe(false)
    await vi.waitFor(() => expect(getComputedStyle(sheet).display).toBe("none"))
    expect(Inspector.selected?.label).toBe('<ui-button "Go" />')
    // its marching ants still show
    expect(document.querySelectorAll("body > .InspectorSelected:not([hidden])").length).toBe(1)
  })

  test("Esc puts the sheet away;  inspecting again puts it down until the next select", async () => {
    const area = await inArea(`<ui-button>Go</ui-button>`)
    cleanups.push(Inspector.watch(area))
    await mount(() => <InspectorPane />)
    await Viewport.resize(390, 844)
    const pickButton = () => {
      area.querySelector("ui-button")!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
      flush()
    }
    Inspector.toggle()
    pickButton()
    expect(Inspector.isSheetUp).toBe(true)
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    flush()
    expect(Inspector.isSheetUp).toBe(false)

    pickButton() // not inspecting:  the app has its clicks
    expect(Inspector.isSheetUp).toBe(false)
    Inspector.startInspecting()
    pickButton()
    expect(Inspector.isSheetUp).toBe(true)
    Inspector.startInspecting()
    flush()
    expect(Inspector.isSheetUp).toBe(false)
  })
})

describe("things inside things", () => {
  /** A stand-in for a spell class:  its class carries a `schema` symbol, as the runtime's do, and it has `toJSON()`. */
  class Pile {
    name = "discards"
    cards: Pile[] = []
    toJSON() {
      return { $type: "Pile" }
    }
    *[Symbol.iterator]() {
      yield* this.cards
    }
  }

  Object.defineProperty(Pile, Symbol("schema"), { value: {} })

  test("a spell thing is one, a plain value or object isn't", () => {
    expect(isThing(new Pile())).toBe(true)
    expect(isThing({ name: "x" })).toBe(false)
    expect(isThing("discards")).toBe(false)
    expect(isThing(document.createElement("div"))).toBe(false)
  })

  test("a list's items;  a title by type and name, a list item's place when it has no name", () => {
    const pile = new Pile()
    pile.cards = [new Pile()]
    expect(itemsOf(pile)).toEqual(pile.cards)
    expect(Inspector.thingLabel(pile)).toBe('Pile "discards"')
    pile.name = ""
    expect(Inspector.thingLabel(pile, "#3")).toBe("Pile #3")
    // its type in words, from the class name when the program doesn't say:  `StockPile` => `Stock Pile` (I108)
    class StockPile {}
    expect(Inspector.thingLabel(new StockPile(), "", null)).toBe("Stock Pile")
  })

  test('a thing named in its language\'s own word:  Spanish\'s `su "nombre" es ...` titles it `Carta "<nombre>"`', async () => {
    // as opening a Spanish project does:  a language past English loads on first use
    await SP.Language.loadFor(["es"])
    class Carta {}
    const carta = Object.assign(new Carta(), { nombre: "dama de espadas" })
    expect(Inspector.nameOf(carta, ["es"])).toBe("dama de espadas")
    expect(Inspector.nameOf(carta, ["en"])).toBe("")
    expect(Inspector.nameOf(Object.assign(new Carta(), { name: "queen" }), ["es", "en"])).toBe("queen")
  })
})

/** An app area holding `html`, on the page for the test. */
async function inArea(html: string): Promise<HTMLElement> {
  await uiReady
  const area = document.body.appendChild(document.createElement("div"))
  area.innerHTML = html
  cleanups.push(() => area.remove())
  await ElementFixture.settle(area)
  return area
}

/** `component`, rendered on the page for the test. */
async function mount(component: () => unknown): Promise<HTMLElement> {
  await uiReady
  const host = document.body.appendChild(document.createElement("div"))
  const dispose = render(component as () => never, host)
  cleanups.push(() => {
    dispose()
    host.remove()
  })
  flush()
  await ElementFixture.settle(host)
  return host
}
