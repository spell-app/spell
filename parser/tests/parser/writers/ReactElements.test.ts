import { describe, expect, test } from "vite-plus/test"

import { ReactElements } from "spell/parser/parser/writers/ReactElements"

describe("ReactElements", () => {
  const manifest = {
    schemaVersion: "2.1.0",
    modules: [
      {
        declarations: [
          {
            tagName: "ui-rating",
            attributes: [{ name: "value" }, { name: "max" }],
            events: [{ name: "ui-changed" }],
            slots: [{ name: "" }]
          },
          { name: "helper, not an element" }
        ]
      },
      {}
    ]
  }

  test("fromManifest():  each declaration with a tag, its attributes, events and slots", () => {
    const elements = ReactElements.fromManifest(manifest, "spell")
    expect(elements.source).toBe("spell")
    const rating = elements.element("ui-rating")!
    expect([...rating.attributes]).toEqual(["value", "max"])
    expect(rating.events).toEqual(["ui-changed"])
    expect(rating.slots).toEqual([""])
  })

  test("element():  Spell's short tag and the full one are the same element;  none for an unknown one", () => {
    const elements = ReactElements.fromManifest(manifest, "app")
    expect(elements.element("rating")).toBe(elements.element("ui-rating"))
    expect(elements.element("ui-dial")).toBeUndefined()
  })

  test("fromManifest():  throws for anything that isn't a manifest", () => {
    expect(() => ReactElements.fromManifest({ tags: [] }, "app")).toThrow(/no `modules` list/)
    expect(() => ReactElements.fromManifest(undefined, "app")).toThrow(TypeError)
  })
})
