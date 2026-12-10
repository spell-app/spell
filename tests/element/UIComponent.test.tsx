import { onTestFinished, describe, expect, test, vi } from "vite-plus/test"
import { createContext, createSignal, flush, Show, useContext } from "solid-js"
import { Dynamic, render, type JSX } from "@solidjs/web"

import {
  UIComponent,
  type AttributeSpec,
  type ComponentVocabulary,
  type DOMElement,
  type UIComponentClass
} from "spell/element"
import { ElementFixture } from "spell/test-helpers/ElementFixture"

/**
 * `UIComponent`:  each element draws in a Solid root of its OWN.
 * - A slotted element's root never belongs to the `<slot>` it lands in:  a host may re-create its slots freely.
 * - A Solid context never reaches inside an element (epic `spell-element`, Q9):  `<ui-root>`'s `appContext` does,
 *   tested with Spell UI's root (`tests/ui/components/ui-root/UIRoot.appContext.test.tsx`).
 */

/** A test element's component, its attributes read by name (`register()` puts a getter on the class for each). */
type TestComponent = UIComponent & Record<string, unknown>

/** How many test tags `defineElement()` has made:  each test defines its own. */
let tagCount = 0

/** A fresh test tag, `<x-<noun>-<n>>`. */
function nextTag(noun: string): string {
  return `x-${noun}-${++tagCount}`
}

/** Define test element `tag` (default a fresh one) whose `render()` returns `draw(component)`;  returns the tag. */
function defineElement(
  noun: string,
  draw: (component: TestComponent) => JSX.Element,
  attributes: readonly AttributeSpec[] = [],
  tag = nextTag(noun)
): string {
  const vocabulary = {
    tag,
    noun,
    attributes,
    events: [],
    slots: [],
    parts: [],
    states: [],
    texts: []
  } satisfies ComponentVocabulary
  /** The test element's component. */
  class TestElement extends UIComponent {
    render(): JSX.Element {
      return draw(this as unknown as TestComponent)
    }
  }
  Object.defineProperty(TestElement.prototype, "vocabulary", { value: vocabulary })
  ;(TestElement as unknown as UIComponentClass & typeof UIComponent).define()
  return tag
}

/** The `label` attribute of `defineLabel()`'s elements. */
const LABEL: AttributeSpec = { name: "label", kind: "string", description: "What it shows." }

/** The `wide` attribute of `defineSwapHost()`'s elements. */
const WIDE: AttributeSpec = { name: "wide", kind: "boolean", description: "Swap the slot into a `<section>`." }

/** Define an element showing its `label` attribute. */
function defineLabel(): string {
  return defineElement("label", (component) => <span>{component.label as string}</span>, [LABEL])
}

/** Define a host whose `<Show>` swaps the element holding its ONLY `<slot>`:  `<div>` <=> `<section>`. */
function defineSwapHost(tag?: string): string {
  return defineElement(
    "swap-host",
    (component) => (
      <Show
        when={component.wide as boolean}
        fallback={
          <div>
            <slot />
          </div>
        }
      >
        <section>
          <slot />
        </section>
      </Show>
    ),
    [WIDE],
    tag
  )
}

/** A fresh container on the page, removed after the test. */
function container(): HTMLElement {
  const element = document.createElement("div")
  document.body.append(element)
  onTestFinished(() => element.remove())
  return element
}

/** Text an element draws into its shadow root. */
function text(element: Element): string | null | undefined {
  return element.shadowRoot?.textContent
}

////////////////
// ## Solid roots
////////////////

describe("UIComponent.mount() Solid roots", () => {
  test("a slotted element keeps updating after its host's `<Show>` re-creates the `<slot>`", async () => {
    const hostTag = defineSwapHost()
    const childTag = defineLabel()
    const host = await ElementFixture.render<DOMElement & { wide: boolean }>(
      `<${hostTag}><${childTag} label="before"></${childTag}></${hostTag}>`
    )
    const child = host.querySelector(childTag) as DOMElement & { label: string }
    host.wide = true
    await ElementFixture.settle()
    child.label = "after"
    await ElementFixture.settle()
    expect({ swapped: !!host.shadowRoot!.querySelector("section > slot"), text: text(child) }).toEqual({
      swapped: true,
      text: "after"
    })
  })

  test("the same with the child connected BEFORE its host was defined", async () => {
    const childTag = defineLabel()
    const hostTag = nextTag("swap-host")
    const root = container()
    root.innerHTML = `<${hostTag}><${childTag} label="before"></${childTag}></${hostTag}>`
    const child = root.querySelector(childTag) as DOMElement & { label: string }
    await child.ready
    defineSwapHost(hostTag)
    const host = root.querySelector(hostTag) as DOMElement & { wide: boolean }
    await ElementFixture.settle(root)
    host.wide = true
    await ElementFixture.settle(root)
    child.label = "after"
    await ElementFixture.settle(root)
    expect(text(child)).toBe("after")
  })

  test("a slotted element an APP created keeps updating after the host's `<Show>` re-creates the `<slot>`", async () => {
    const hostTag = defineSwapHost()
    const childTag = defineLabel()
    const [label, setLabel] = createSignal("before")
    const root = container()
    const dispose = render(
      () => (
        <Dynamic component={hostTag}>
          <Dynamic component={childTag} label={label()} />
        </Dynamic>
      ),
      root
    )
    onTestFinished(dispose)
    const host = root.querySelector(hostTag) as DOMElement & { wide: boolean }
    const child = root.querySelector(childTag) as DOMElement
    await ElementFixture.settle(root)
    const first = text(child)
    host.wide = true
    await ElementFixture.settle(root)
    setLabel("after")
    await ElementFixture.settle(root)
    expect({ first, last: text(child) }).toEqual({ first: "before", last: "after" })
  })

  test("an element created by `innerHTML` inside another element's shadow root draws and updates", async () => {
    const childTag = defineLabel()
    const outer = defineElement("outer", () => <div />)
    const host = await ElementFixture.render(`<${outer}></${outer}>`)
    // content arriving LATER, outside any render (a lazy template, `innerHTML`):  no Solid owner while it connects
    host.shadowRoot!.querySelector("div")!.innerHTML = `<${childTag} label="first"></${childTag}>`
    const child = host.shadowRoot!.querySelector(childTag) as DOMElement & { label: string }
    await child.ready
    const first = text(child)
    child.label = "second"
    await ElementFixture.settle(host)
    expect({ first, last: text(child) }).toEqual({ first: "first", last: "second" })
  })

  test("an element outlives the app that created it:  it keeps updating until `dispose()`", async () => {
    const tag = defineLabel()
    const [shown, setShown] = createSignal(true)
    const root = container()
    const dispose = render(
      () => (
        <Show when={shown()}>
          <Dynamic component={tag} label="before" />
        </Show>
      ),
      root
    )
    onTestFinished(dispose)
    const element = root.querySelector(tag) as DOMElement & { label: string }
    await ElementFixture.settle(root)
    // the app's branch goes, and the element with it;  the page puts the element back elsewhere
    setShown(false)
    flush()
    expect(element.isConnected).toBe(false)
    root.append(element)
    element.label = "moved"
    await ElementFixture.settle(root)
    const moved = text(element)
    element.dispose()
    element.label = "disposed"
    await ElementFixture.settle(root)
    expect({ moved, disposed: text(element) }).toEqual({ moved: "moved", disposed: "" })
  })

  test("deliberate:  context an app provides around an element never reaches inside it (`appContext` does)", () => {
    const Theme = createContext("missing")
    const tag = defineElement("reader", () => <span>{useContext(Theme)}</span>)
    const root = container()
    const dispose = render(
      () => (
        <Theme value="dark">
          <Dynamic component={tag} />
        </Theme>
      ),
      root
    )
    onTestFinished(dispose)
    expect(text(root.querySelector(tag)!)).toBe("missing")
  })

  test("deliberate:  context a component provides around its `<slot>` never reaches slotted elements", async () => {
    const Context = createContext("missing")
    const providerTag = defineElement("slot-provider", () => (
      <Context value="slot">
        <slot />
      </Context>
    ))
    const readerTag = defineElement("slot-reader", () => <span>{useContext(Context)}</span>)
    const host = await ElementFixture.render(`<${providerTag}><${readerTag}></${readerTag}></${providerTag}>`)
    expect(text(host.querySelector(readerTag)!)).toBe("missing")
  })
})

////////////////
// ## Shared words
//
// `link`, `font`, `tooltip` and `label`:  every element takes them (epic `ui-gaps` P3);
// `shadow`, `width`, `min-width` and `max-width` too (epic `language` P35, I63).
////////////////

/** `UIComponent`'s protected `followLink()` hook, as a test spies on it. */
type LinkFollower = { followLink(link: string, target: string | undefined): void }

describe("UIComponent.define()", () => {
  test("a vocabulary that leaves its lists out defines, each list empty", async () => {
    const tag = nextTag("small")
    const vocabulary = Object.freeze({ tag, noun: "small", attributes: [] })
    /** A subclass's small vocabulary, as a project writes one in JavaScript. */
    class SmallElement extends UIComponent {
      render(): JSX.Element {
        return <b>small</b>
      }
    }
    Object.defineProperty(SmallElement.prototype, "vocabulary", { value: vocabulary, configurable: true })
    ;(SmallElement as unknown as UIComponentClass & typeof UIComponent).define()
    const element = await ElementFixture.render(`<${tag}></${tag}>`)
    expect(element.shadowRoot!.textContent).toBe("small")
    const completed = SmallElement.prototype.vocabulary as ComponentVocabulary
    expect([completed.slots, completed.texts, completed.events]).toEqual([[], [], []])
  })
})

describe("UIComponent shared words", () => {
  /** Render `<tag ...>` (`attributes`:  its attribute text) and wait for it. */
  async function shown(attributes: string, draw: (component: TestComponent) => JSX.Element = () => <span>text</span>) {
    const tag = defineElement("words", draw)
    return ElementFixture.render<DOMElement>(`<${tag} ${attributes}></${tag}>`)
  }

  test("a click goes to its `link`, in its `target`", async () => {
    const follow = vi.spyOn(UIComponent.prototype as unknown as LinkFollower, "followLink").mockImplementation(() => {})
    onTestFinished(() => follow.mockRestore())
    const element = await shown(`link="help.html" target="_blank"`)
    expect(element.matches(":state(linked)")).toBe(true)
    element.click()
    expect(follow).toHaveBeenCalledWith("help.html", "_blank")
  })

  test("cmd-, ctrl- or shift-click goes to its `link` in a new tab", async () => {
    const follow = vi.spyOn(UIComponent.prototype as unknown as LinkFollower, "followLink").mockImplementation(() => {})
    onTestFinished(() => follow.mockRestore())
    const element = await shown(`link="help.html" target="side"`)
    for (const key of ["metaKey", "ctrlKey", "shiftKey"])
      element.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, [key]: true }))
    element.click()
    expect(follow.mock.calls).toEqual([
      ["help.html", "_blank"],
      ["help.html", "_blank"],
      ["help.html", "_blank"],
      ["help.html", "side"]
    ])
  })

  test("its `link` is followed as a click on an `<a>`, which a running site takes;  once", async () => {
    const element = await shown(`link="/racks/b16"`)
    const seen: (string | null)[] = []
    const listener = (event: MouseEvent) => {
      const link = event.composedPath().find((node) => (node as Element).localName === "a") as Element | undefined
      if (!link) return
      seen.push(link.getAttribute("href"))
      // as a site's frame does:  it shows the page itself
      event.preventDefault()
    }
    document.addEventListener("click", listener)
    onTestFinished(() => document.removeEventListener("click", listener))
    element.click()
    expect(seen).toEqual(["/racks/b16"])
  })

  test("a click on a control of its own inside stays that control's", async () => {
    const follow = vi.spyOn(UIComponent.prototype as unknown as LinkFollower, "followLink").mockImplementation(() => {})
    onTestFinished(() => follow.mockRestore())
    const element = await shown(`link="help.html"`, () => <button>Inside</button>)
    element.shadowRoot!.querySelector("button")!.click()
    expect(follow).not.toHaveBeenCalled()
  })

  test("`linkTo` / `linkTarget`:  a family's own `<a>` goes to its `link`, in its `target`;  nowhere while disabled", async () => {
    const element = await shown(`link="help.html" target="_blank"`, (component) => (
      <a href={component.linkTo} target={component.linkTarget}>
        go
      </a>
    ))
    const anchor = element.shadowRoot!.querySelector("a")!
    const linked = { href: anchor.getAttribute("href"), target: anchor.getAttribute("target") }
    element.setAttribute("disabled", "")
    await ElementFixture.settle()
    const disabled = { href: anchor.getAttribute("href"), target: anchor.getAttribute("target") }
    expect({ linked, disabled }).toEqual({
      linked: { href: "help.html", target: "_blank" },
      disabled: { href: null, target: null }
    })
  })

  test("`font` sets a state per word written, and clears the rest", async () => {
    const element = await shown(`font="bold italic"`)
    expect([element.matches(":state(font-bold)"), element.matches(":state(font-italic)")]).toEqual([true, true])
    element.setAttribute("font", "italic")
    await ElementFixture.settle()
    expect([element.matches(":state(font-bold)"), element.matches(":state(font-italic)")]).toEqual([false, true])
  })

  test("a size in `font` writes its `--ui-font-size` (and line height), and takes them away again", async () => {
    const element = await shown(`font="bold 10/20"`)
    const written = () => ({
      size: element.style.getPropertyValue("--ui-font-size"),
      leading: element.style.getPropertyValue("--ui-line-height"),
      state: element.matches(":state(font-size)")
    })
    const leading = written()
    element.setAttribute("font", "14")
    await ElementFixture.settle()
    const size = written()
    element.setAttribute("font", "bold")
    await ElementFixture.settle()
    expect([leading, size, written()]).toEqual([
      { size: "10px", leading: "2", state: true },
      { size: "14px", leading: "", state: true },
      { size: "", leading: "", state: false }
    ])
  })

  test("`shadow` writes its hue as `--_ui-shadow-color`, with `:state(shadow)`, and takes them away again", async () => {
    const element = await shown(`shadow="yellow"`)
    const written = () => ({
      color: element.style.getPropertyValue("--_ui-shadow-color"),
      state: element.matches(":state(shadow)")
    })
    const yellow = written()
    element.removeAttribute("shadow")
    await ElementFixture.settle()
    expect([yellow, written()]).toEqual([
      { color: "var(--ui-yellow)", state: true },
      { color: "", state: false }
    ])
  })

  test("`width`, `min-width`, `max-width` write their lengths and states, on the element's own box", async () => {
    const element = await shown(`min-width="16em" max-width="26em"`)
    const written = () => ({
      min: element.style.getPropertyValue("--_ui-min-width"),
      max: element.style.getPropertyValue("--_ui-max-width"),
      width: element.style.getPropertyValue("--_ui-width"),
      states: ["width", "min-width", "max-width", "sized-inside"].filter((name) => element.matches(`:state(${name})`))
    })
    const range = written()
    element.removeAttribute("min-width")
    element.removeAttribute("max-width")
    element.setAttribute("width", "10em")
    await ElementFixture.settle()
    const width = written()
    element.removeAttribute("width")
    await ElementFixture.settle()
    expect([range, width, written()]).toEqual([
      { min: "16em", max: "26em", width: "", states: ["min-width", "max-width"] },
      { min: "", max: "", width: "10em", states: ["width"] },
      { min: "", max: "", width: "", states: [] }
    ])
  })

  test("`opacity` writes `--_ui-opacity` and `:state(opacity)`:  a number, a percentage as its number;  else nothing", async () => {
    const element = await shown(`opacity="0.33"`)
    const written = () => ({
      opacity: element.style.getPropertyValue("--_ui-opacity"),
      state: element.matches(":state(opacity)")
    })
    const number = written()
    element.setAttribute("opacity", "50%")
    await ElementFixture.settle()
    const percentage = written()
    element.setAttribute("opacity", "dim")
    await ElementFixture.settle()
    const word = written()
    element.setAttribute("opacity", "1.5")
    await ElementFixture.settle()
    expect([number, percentage, word, written()]).toEqual([
      { opacity: "0.33", state: true },
      { opacity: "0.5", state: true },
      { opacity: "", state: false },
      { opacity: "", state: false }
    ])
  })

  test("`opacity` goes on the shadow root's top-level boxes where the element is `display: contents`", async () => {
    const element = await shown(`opacity="0.5" style="display: contents"`)
    expect(element.matches(":state(sized-inside)")).toBe(true)
  })

  test("the widths go on the shadow root's top-level boxes where the element is `display: contents`", async () => {
    const element = await shown(`width="10em" style="display: contents"`)
    expect(element.matches(":state(sized-inside)")).toBe(true)
  })

  test("`tooltip` writes the element's `title`, and takes it away again", async () => {
    const element = await shown(`tooltip="Saves it"`)
    expect(element.title).toBe("Saves it")
    element.removeAttribute("tooltip")
    await ElementFixture.settle()
    expect(element.hasAttribute("title")).toBe(false)
  })

  test("`movable` and `resizable`:  a grab cursor, the browser's grip;  taken off again (epic mockup P14)", async () => {
    const element = await shown(`movable resizable="vertically" style="display: block; height: 40px"`)
    expect([element.style.cursor, element.style.resize]).toEqual(["grab", "vertical"])
    element.removeAttribute("movable")
    element.removeAttribute("resizable")
    await ElementFixture.settle()
    expect([element.style.cursor, element.style.resize]).toEqual(["", ""])
  })

  test("`label` names the element;  a family's own `label` is left to mean what it means", async () => {
    const element = await shown(`label="Close"`)
    expect(element.internals.ariaLabel).toBe("Close")
    const tag = defineLabel()
    const own = await ElementFixture.render<DOMElement>(`<${tag} label="Shown"></${tag}>`)
    expect(own.internals.ariaLabel).toBe(null)
  })
})

////////////////
// ## Parent
////////////////

/** A vocabulary's `parent` attribute. */
const PARENT: AttributeSpec = { name: "parent", kind: "string", description: "The id of the container it joins." }

describe("UIComponent parent", () => {
  test("an element whose vocabulary declares `parent` joins the container with that id;  another tag stays put", async () => {
    const joiner = defineElement("joiner", () => <slot />, [PARENT])
    const plain = defineElement("plain", () => <slot />)
    const root = container()
    root.innerHTML =
      `<div id="box-${tagCount}"></div><${joiner} parent="box-${tagCount}"></${joiner}>` +
      `<${plain} parent="box-${tagCount}"></${plain}>`
    await ElementFixture.settle(root)
    const box = root.querySelector("div")!
    expect({
      joined: box.querySelector(joiner) !== null,
      stayed: root.querySelector(`:scope > ${plain}`) !== null
    }).toEqual({ joined: true, stayed: true })
  })
})

////////////////
// ## Its own `:host` rule
////////////////

/** A `gap` attribute, in pixels. */
const GAP: AttributeSpec = { name: "gap", kind: "string", description: "Pixels between its children." }

/** Define a test element whose `:host` rule is `layout(component)`, from its `gap`. */
function defineLayout(layout: (component: TestComponent) => string): string {
  const tag = nextTag("layout")
  const vocabulary = {
    tag,
    noun: "layout",
    attributes: [GAP],
    events: [],
    slots: [],
    parts: [],
    states: [],
    texts: []
  } satisfies ComponentVocabulary
  /** The test element's component:  its own `:host` rule. */
  class LayoutElement extends UIComponent {
    protected get hostLayout(): string {
      return layout(this as unknown as TestComponent)
    }

    render(): JSX.Element {
      return <slot />
    }
  }
  Object.defineProperty(LayoutElement.prototype, "vocabulary", { value: vocabulary })
  ;(LayoutElement as unknown as UIComponentClass & typeof UIComponent).define()
  return tag
}

describe("UIComponent hostLayout", () => {
  test("a class's own `:host` rule follows its attributes, in a sheet of its own;  its `style` stays the page's", async () => {
    const tag = defineLayout((component) => `display: flex;  gap: ${(component.gap as string | undefined) ?? 0}px`)
    const element = await ElementFixture.render<DOMElement>(`<${tag} gap="7"><i>a</i><i>b</i></${tag}>`)
    const before = getComputedStyle(element).columnGap
    element.setAttribute("gap", "3")
    await ElementFixture.settle()
    expect({
      before,
      after: getComputedStyle(element).columnGap,
      display: getComputedStyle(element).display,
      sheets: element.shadowRoot!.adoptedStyleSheets.length,
      style: element.getAttribute("style")
    }).toEqual({ before: "7px", after: "3px", display: "flex", sheets: 1, style: null })
  })

  test("elements with the same declarations share ONE sheet;  new declarations swap theirs (solid-2-final P4)", async () => {
    const tag = defineLayout((component) => `gap: ${(component.gap as string | undefined) ?? 0}px`)
    const host = await ElementFixture.render(`<div><${tag} gap="5"></${tag}><${tag} gap="5"></${tag}></div>`)
    const [one, two] = [...host.querySelectorAll<DOMElement>(tag)]
    const shared = one!.shadowRoot!.adoptedStyleSheets[0]
    expect(two!.shadowRoot!.adoptedStyleSheets[0]).toBe(shared)
    two!.setAttribute("gap", "9")
    await ElementFixture.settle()
    expect({
      one: [...one!.shadowRoot!.adoptedStyleSheets],
      two: two!.shadowRoot!.adoptedStyleSheets.length,
      isOther: two!.shadowRoot!.adoptedStyleSheets[0] !== shared,
      gap: getComputedStyle(two!).columnGap
    }).toEqual({ one: [shared], two: 1, isOther: true, gap: "9px" })
  })

  test("a class without one adopts no sheet for it", async () => {
    const tag = defineLabel()
    const element = await ElementFixture.render<DOMElement>(`<${tag} label="x"></${tag}>`)
    expect(element.shadowRoot!.adoptedStyleSheets.length).toBe(0)
  })
})

////////////////
// ## Moving
////////////////

describe("UIComponent moved with `moveBefore()`", () => {
  test("keeps its component and what it drew:  `onMove()`, no `onDisconnect()` / `onConnect()`", async () => {
    const tag = defineLabel()
    const element = await ElementFixture.render<DOMElement>(`<${tag} label="x"></${tag}>`)
    const target = document.createElement("div")
    element.parentElement!.after(target)
    onTestFinished(() => target.remove())
    const component = element.component!
    const drawn = element.shadowRoot!.firstElementChild
    const calls: string[] = []
    for (const hook of ["onConnect", "onDisconnect", "onMove"] as const) {
      const original = component[hook].bind(component)
      vi.spyOn(component, hook).mockImplementation(() => {
        calls.push(hook)
        original()
      })
    }
    ;(target as Element & { moveBefore(node: Node, child: Node | null): void }).moveBefore(element, null)
    expect(element.parentElement).toBe(target)
    expect(calls).toEqual(["onMove"])
    expect(element.component).toBe(component)
    expect(element.shadowRoot!.firstElementChild).toBe(drawn)
  })
})
