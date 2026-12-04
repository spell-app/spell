import { parseHTML } from "linkedom"
import { createSignal, flush, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, h, List, Thing } from "spell/parser/core"
import type { Drawing } from "spell/parser/core/drawing"

/**
 * Any value drawn in braces, whatever it turns out to be as the page runs (epic `data-explorer` I15, I17):
 * `core.valueShown()`, and `core.propertyShown()`, what `{the row's (prop) property}` and a cell's `value={...}`
 * compile to.  A date or a record handed to Solid as it was broke the whole row around it.
 */

/** `a "director" is a thing`:  its name. */
class Director extends Thing {
  static {
    this.declareProp("name", { type: "text" })
  }
  get name(): string {
    return this.getProp("name")
  }
  set name(value: string) {
    this.setProp("name", value)
  }
}

/** `a "film" is a thing`, released on a date, its director loaded by its id;  its studio by address. */
class Film extends Thing {
  static {
    this.declareProp("title", { type: "text" })
    this.declareProp("released", { type: "date" })
    this.declareProp("directorId", { type: "text" })
    this.declareProp("director", { type: "Director", link: true, inPlaces: false, loadedBy: "directorId" })
    this.declareProp("lead", { type: "Director" })
    this.declareProp("studio", { type: "Director", link: true })
  }
  get title(): string {
    return this.getProp("title")
  }
  set title(value: string) {
    this.setProp("title", value)
  }
  get released(): Date {
    return this.getProp("released")
  }
  set released(value: Date) {
    this.setProp("released", value)
  }
  get directorId(): unknown {
    return this.getProp("directorId")
  }
  set directorId(value: unknown) {
    this.setProp("directorId", value)
  }
  /** Reading it would ask the film's place for the director:  never, only showing it. */
  get director(): Director {
    throw new Error("the director was read")
  }
  get lead(): Director {
    return this.getProp("lead")
  }
  /** A link read from its place, living under the film:  this one's place answers that it has none. */
  get studio(): Director {
    throw new Error("GET /films/f1/studio answered 404 Not Found")
  }
  set lead(value: Director) {
    this.setProp("lead", value)
  }
}

describe("valueShown() and propertyShown()", () => {
  let page: ReturnType<typeof parseHTML>
  let element: HTMLElement
  let dispose: (() => void) | undefined

  beforeAll(() => {
    page = parseHTML("<!doctype html><html><head></head><body></body></html>")
    for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
      vi.stubGlobal(name, page[name as keyof typeof page])
    }
    useSolid({ createSignal, getObserver, flush })
  })

  beforeEach(() => {
    core.resetRuntime()
    element = page.document.createElement("div")
    page.document.body.appendChild(element)
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    element.remove()
  })

  /** What `drawing()` puts on the page. */
  function drawn(drawing: () => Drawing): string {
    dispose = render(drawing, element)
    core.flush()
    return element.innerHTML
  }

  test("a date in words, as the program shows dates;  text, numbers and nothing as they are", () => {
    const day = new Date(2026, 10, 7)
    expect(core.valueShown(day)).toBe(core.dateShown(day))
    expect(core.valueShown("Dune")).toBe("Dune")
    expect(core.valueShown(3)).toBe(3)
    expect(core.valueShown(undefined)).toBe(undefined)
  })

  test("a record by its name, else its id;  a plain object as its JSON;  a list with commas", () => {
    const director = new Director({ name: "Ann Lee" })
    expect(core.valueShown(director)).toBe("Ann Lee")
    const unnamed = new Film({ id: "f1" })
    expect(core.valueShown(unnamed)).toBe("f1")
    expect(core.valueShown({ a: 1 })).toBe(`{"a":1}`)
    const day = new Date(2026, 10, 7)
    expect(core.valueShown([director, day, "x"])).toBe(`Ann Lee, ${core.dateShown(day)}, x`)
  })

  test("a property by its words:  a date in words, a record by its name, drawn without breaking", () => {
    const day = new Date(2026, 10, 7)
    const film = new Film({ title: "Dune", released: day, lead: new Director({ name: "Ann Lee" }) })
    expect(core.propertyShown(film, "released")).toBe(core.dateShown(day))
    expect(core.propertyShown(film, { name: "lead" })).toBe("Ann Lee")
    expect(core.propertyShown(film, "title")).toBe("Dune")
    expect(drawn(() => h("span", {}, () => core.propertyShown(film, "released")) as unknown as Drawing)).toBe(
      `<span>${core.dateShown(day)}</span>`
    )
  })

  test("a link loaded by an id:  its id, drawn as a link, never reading the record (epic I17)", () => {
    const film = new Film({ title: "Dune", directorId: "d7" })
    expect(drawn(() => core.propertyShown(film, "director"))).toBe(`<ui-link>d7</ui-link>`)
  })

  test("a link loaded by ids:  each id's link, with commas;  none, nothing", () => {
    const film = new Film({ directorId: new List({ items: ["d1", "d2"] }) })
    expect(drawn(() => core.propertyShown(film, "director"))).toBe(`<ui-link>d1</ui-link>, <ui-link>d2</ui-link>`)
    expect(core.propertyShown(new Film(), "director")).toBe(undefined)
  })

  test("a link read from its place that fails:  a ⚠ with why, not the drawing around it", () => {
    const film = new Film({ id: "f1", title: "Dune" })
    vi.spyOn(core.console, "error").mockImplementation(() => {})
    const html = drawn(() => h("span", {}, () => core.propertyShown(film, "studio")) as unknown as Drawing)
    expect(html).toContain(`class="spell-draw-error"`)
    expect(html).toContain(`title="GET /films/f1/studio answered 404 Not Found"`)
  })

  test("... inside an element with a <failed>:  what that says instead", () => {
    const film = new Film({ id: "f1", title: "Dune" })
    vi.spyOn(core.console, "error").mockImplementation(() => {})
    const html = drawn(() =>
      core.drawLooking("", () => h("span", {}, () => core.propertyShown(film, "studio")) as unknown as Drawing, true, {
        failed: () => "none"
      })
    )
    expect(html).not.toContain("spell-draw-error")
    expect(html).toContain("none")
  })
})
