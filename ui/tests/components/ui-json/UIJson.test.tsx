import { beforeEach, describe, expect, onTestFinished, test, vi } from "vite-plus/test"

import { expectAccessible } from "spell/test-helpers/A11y"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { UI } from "spell/ui/core"
import type { DOMJsonElement } from "spell/ui/components/ui-json"

import "spell/ui/components/ui-json"
import "spell/ui/components/ui-tree"
import "spell/ui/components/ui-tree-diagram"
import "spell/ui/components/ui-diagram"

/** Element-markup examples, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-json/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** A file a `source` loads:  answered by the stub of `fetch` below. */
const DATA_URL = "/test-data/tree.json"

/** Render `<ui-json>` markup, settled. */
async function json(html: string) {
  const element = await ElementFixture.render<DOMJsonElement>(html)
  await ElementFixture.settle()
  return element
}

/** Answer `DATA_URL` with `text`, for this test. */
function serve(text: string) {
  const real = globalThis.fetch
  const stub = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = String(input instanceof Request ? input.url : input)
    return url.endsWith(DATA_URL) ? Promise.resolve(new Response(text)) : real(input, init)
  })
  onTestFinished(() => stub.mockRestore())
}

/** The labels a diagram draws. */
function labels(diagram: Element): string[] {
  return [...diagram.shadowRoot!.querySelectorAll("g[part~=node] text.label")].map((text) => text.textContent ?? "")
}

beforeEach(async () => {
  const ui = await UI.load()
  ui.sources.forget()
})

describe("<ui-json> value", () => {
  test("parses its own text, and draws it as an outline", async () => {
    const element = await json(`<ui-json>{ "a": [1, 2, { "b": "[not a fill-in]" }] }</ui-json>`)
    expect(element.value).toEqual({ a: [1, 2, { b: "[not a fill-in]" }] })
    expect(getComputedStyle(element).display).toBe("block")
    expect(element.shadowRoot!.querySelector("[part~=viewer]")).not.toBeNull()
  })

  test("`hidden` shows nothing", async () => {
    const element = await json(`<ui-json hidden>{ "a": 1 }</ui-json>`)
    expect(getComputedStyle(element).display).toBe("none")
    expect(element.value).toEqual({ a: 1 })
  })

  test("reads a script child too:  the safe way to hold a `<` in a page", async () => {
    const element = await json(`<ui-json><script type="application/json">{ "tag": "<b>" }</script></ui-json>`)
    expect(element.value).toEqual({ tag: "<b>" })
  })

  test("empty text is no data, and no error", async () => {
    const element = await json(`<ui-json></ui-json>`)
    expect(element.value).toBeUndefined()
    expect(element.matches(":state(error)")).toBe(false)
  })

  test("`value` set holds the very object:  no JSON round trip, no `ui-changed`, not `dirty`", async () => {
    const element = await json(`<ui-json>{ "a": 1 }</ui-json>`)
    const changed = vi.fn()
    element.addEventListener("ui-changed", changed)
    const data = { a: 2, big: [{ id: "x" }] }
    element.value = data
    await ElementFixture.settle()
    expect(element.value).toBe(data)
    expect(element.content).toBe(`{ "a": 1 }`)
    expect(changed).not.toHaveBeenCalled()
    expect(element.dirty).toBe(false)
    expect(element.shadowRoot!.querySelector("[part~=viewer]")!.textContent).toContain('"big"')
  })

  test("`value` set before the family draws it is kept, as it is", async () => {
    const element = document.createElement("ui-json") as DOMJsonElement
    const data = { early: true }
    element.value = data
    expect(element.value).toBe(data)
    document.body.append(element)
    onTestFinished(() => element.remove())
    await ElementFixture.settle()
    expect(element.value).toBe(data)
    expect(element.dirty).toBe(false)
  })

  test("a new `content` replaces a `value` set:  that one is an edit, `ui-changed` and `dirty`", async () => {
    const element = await json(`<ui-json>{ "a": 1 }</ui-json>`)
    element.value = { a: 2 }
    await ElementFixture.settle()
    const changed = vi.fn()
    element.addEventListener("ui-changed", (event) => changed((event as CustomEvent).detail.value))
    element.content = `{ "a": 3 }`
    await ElementFixture.settle()
    expect(element.value).toEqual({ a: 3 })
    expect(changed).toHaveBeenCalledTimes(1)
    expect(changed).toHaveBeenCalledWith({ a: 3 })
    expect(element.dirty).toBe(true)
  })

  test("`save()` writes a `value` set into `content`, as JSON, and keeps the object", async () => {
    const element = await json(`<ui-json></ui-json>`)
    const data = { a: [1, 2] }
    element.value = data
    await ElementFixture.settle()
    expect(await element.save()).toBe(true)
    expect(JSON.parse(element.content)).toEqual(data)
    expect(element.value).toBe(data)
    expect(element.dirty).toBe(false)
  })

  test("a value with its own `toJSON()` shows what that gives:  a thing's whole record, a date's text", async () => {
    // as a Spell thing holds its properties:  out of its own fields, all of them in its JSON
    class Record {
      readonly jobId = "j1"
      readonly #props = { status: "done", made: new Date("2026-01-02T03:04:05Z") }
      toJSON() {
        return { $type: "Record", jobId: this.jobId, ...this.#props }
      }
    }
    const element = await json(`<ui-json depth="2"></ui-json>`)
    element.value = { record: new Record() }
    await ElementFixture.settle()
    const text = element.shadowRoot!.querySelector("[part~=viewer]")!.textContent!
    expect(text).toContain('"status"')
    expect(text).toContain('"done"')
    expect(text).toContain('"2026-01-02T03:04:05.000Z"')
    expect(text).not.toContain("{}")
    // closed, its one line shows the same JSON
    element.value = new Record()
    element.setAttribute("depth", "0")
    await ElementFixture.settle()
    // a thing as its JSON says it:  its `$type` too
    expect(element.shadowRoot!.querySelector("[part~=preview]")!.textContent).toMatch(
      /^\{ "\$type": "Record", "jobId": "j1", /
    )
  })

  test("the `value` attribute shows a thing as its JSON says it, every key as it was sent and its `$type`;  any other value as it is;  over its text", async () => {
    // as a Spell json document holds its file:  every key as it was sent, in its JSON
    class DataFile {
      readonly #sent = { channel_data: [1, 2], "odd key": "x" }
      toJSON() {
        return { $type: "DataFile", ...this.#sent }
      }
    }
    const element = await json(`<ui-json depth="2">{ "text": true }</ui-json>`)
    // what compiled spell's `value={its file}` sets:  the attribute's property (`prop:valueGiven`)
    const set = (value: unknown) => ((element as unknown as { valueGiven: unknown }).valueGiven = value)
    set(new DataFile())
    await ElementFixture.settle()
    expect(element.value).toEqual({ $type: "DataFile", channel_data: [1, 2], "odd key": "x" })
    const text = element.shadowRoot!.querySelector("[part~=viewer]")!.textContent!
    expect(text).toContain('"channel_data"')
    expect(text).toContain('"$type"')
    set([1, 2])
    await ElementFixture.settle()
    expect(element.value).toEqual([1, 2])
    // none:  its text again
    set(undefined)
    await ElementFixture.settle()
    expect(element.value).toEqual({ text: true })
  })

  test("`item` shows a thing:  its `data`, else the thing itself;  an element without `data`, nothing", async () => {
    const element = await json(`<ui-json></ui-json>`)
    element.item = { id: "acme", data: { client: "Acme" } }
    await ElementFixture.settle()
    expect(element.value).toEqual({ client: "Acme" })
    expect((element.item as { id: string }).id).toBe("acme")
    element.item = { id: "books" }
    await ElementFixture.settle()
    expect(element.value).toEqual({ id: "books" })
    element.item = document.createElement("div")
    await ElementFixture.settle()
    expect(element.value).toBeUndefined()
  })

  test("slotted as a `<ui-tree>`'s `detail`, it shows each pick's data with no page code", async () => {
    const tree = (await ElementFixture.render(
      `<ui-tree appearance="columns" label="Work" style="height: 200px; width: 900px">
        <ui-json slot="detail"></ui-json>
      </ui-tree>`
    )) as HTMLElement & { items: unknown[]; path: string[] }
    tree.items = [{ id: "acme", label: "Acme", data: { client: "Acme" } }]
    tree.path = ["acme"]
    await ElementFixture.settle()
    expect(tree.querySelector<DOMJsonElement>("ui-json")!.value).toEqual({ client: "Acme" })
  })

  test("follows its text as the page changes it", async () => {
    const element = await json(`<ui-json>{ "a": 1 }</ui-json>`)
    const changed = vi.fn()
    element.addEventListener("ui-changed", changed)
    element.textContent = `{ "a": 3 }`
    await ElementFixture.settle()
    expect(element.value).toEqual({ a: 3 })
    expect(changed).toHaveBeenCalledTimes(1)
  })
})

describe("<ui-json> errors", () => {
  test("text that isn't JSON:  no value, one warning, `ui-error`, `:state(error)`;  fixing it clears them", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    onTestFinished(() => warn.mockRestore())
    const errors = vi.fn()
    addEventListener("ui-error", errors)
    onTestFinished(() => removeEventListener("ui-error", errors))
    const element = await json(`<ui-json>{ not json }</ui-json>`)
    expect(element.value).toBeUndefined()
    expect(element.matches(":state(error)")).toBe(true)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(errors).toHaveBeenCalledTimes(1)
    expect((errors.mock.calls[0]![0] as CustomEvent).detail.kind).toBe("render")
    element.textContent = `{ "a": 1 }`
    await ElementFixture.settle()
    expect(element.value).toEqual({ a: 1 })
    expect(element.matches(":state(error)")).toBe(false)
  })

  test("a `source` that fails warns too:  a `<ui-json>` is often unseen", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    onTestFinished(() => warn.mockRestore())
    const element = await ElementFixture.render<DOMJsonElement>(`<ui-json source="/no/such/file.json"></ui-json>`)
    await expect(element.loaded).rejects.toThrow()
    expect(element.value).toBeUndefined()
    expect(element.matches(":state(error)")).toBe(true)
    expect(warn).toHaveBeenCalled()
  })
})

describe("<ui-json> source", () => {
  test("loads through `UI.sources`:  `loaded`, then `value` and `ui-changed`", async () => {
    serve(`{ "from": "file" }`)
    const element = await ElementFixture.render<DOMJsonElement>(`<ui-json source="${DATA_URL}"></ui-json>`)
    const changed = vi.fn()
    element.addEventListener("ui-changed", changed)
    await element.loaded
    await ElementFixture.settle()
    expect(element.value).toEqual({ from: "file" })
    expect(changed).toHaveBeenCalledTimes(1)
    expect(element.matches(":state(loading)")).toBe(false)
  })
})

describe("<ui-tree-diagram> reading a <ui-json> child", () => {
  test("its data child stays unseen", async () => {
    const diagram = await ElementFixture.render(
      `<ui-tree-diagram><ui-json>{ "label": "Data" }</ui-json></ui-tree-diagram>`
    )
    await ElementFixture.settle()
    expect(diagram.querySelector("ui-json")!.checkVisibility()).toBe(false)
  })

  test("draws its text, and follows it", async () => {
    const diagram = await ElementFixture.render(
      `<ui-tree-diagram><ui-json>{ "label": "Before" }</ui-json></ui-tree-diagram>`
    )
    await ElementFixture.settle()
    expect(labels(diagram)).toEqual(["Before"])
    diagram.querySelector("ui-json")!.textContent = `{ "label": "After" }`
    await ElementFixture.settle()
    expect(labels(diagram)).toEqual(["After"])
  })

  test("draws a `source` file once it's loaded", async () => {
    serve(`{ "label": "Root", "children": [{ "label": "From a file" }] }`)
    const diagram = await ElementFixture.render(
      `<ui-tree-diagram><ui-json source="${DATA_URL}"></ui-json></ui-tree-diagram>`
    )
    await diagram.querySelector<DOMJsonElement>("ui-json")!.loaded
    await ElementFixture.settle()
    expect(labels(diagram)).toEqual(["Root", "From a file"])
  })

  test("follows `value` set by script", async () => {
    const diagram = await ElementFixture.render(
      `<ui-tree-diagram><ui-json>{ "label": "Before" }</ui-json></ui-tree-diagram>`
    )
    await ElementFixture.settle()
    diagram.querySelector<DOMJsonElement>("ui-json")!.value = { label: "Set" }
    await ElementFixture.settle()
    expect(labels(diagram)).toEqual(["Set"])
  })
})

describe("<ui-diagram> reading a <ui-json> child", () => {
  test("its data child stays unseen", async () => {
    const diagram = await ElementFixture.render(
      `<ui-diagram><ui-json>{ "nodes": [{ "id": "a" }] }</ui-json></ui-diagram>`
    )
    await ElementFixture.settle()
    expect(diagram.querySelector("ui-json")!.checkVisibility()).toBe(false)
  })
})

describe("<ui-json> accessibility", () => {
  test.each(Object.keys(EXAMPLES))("axe passes on %s", async (path) => {
    const root = await ElementFixture.render(EXAMPLES[path]!)
    await ElementFixture.settle()
    await expectAccessible(root)
  })
})
