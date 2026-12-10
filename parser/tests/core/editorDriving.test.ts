import { describe, test, expect, afterEach, vi } from "vite-plus/test"

import { core } from "spell/parser/core"

/** Where the editor puts its driver:  `editorDriving.ts`'s key. */
const EDITOR_KEY = Symbol.for("spell:editor")

/** An editor's driver as the editor puts it on its page, each command recorded;  it refuses `saveDraft`. */
function fakeEditor() {
  const runs: unknown[][] = []
  const listeners = new Map<string, Set<(about: unknown) => void>>()
  const driver = {
    run: (command: string, args: readonly unknown[], from: unknown) => {
      runs.push([command, ...args, from])
      return command === "saveDraft" ? "only the editor's own Spell can save a draft" : undefined
    },
    on: (event: string, listener: (about: unknown) => void) => {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event)!.add(listener)
      return () => void listeners.get(event)!.delete(listener)
    }
  }
  ;(globalThis as Record<symbol, unknown>)[EDITOR_KEY] = driver
  const send = (event: string, about?: unknown) => {
    for (const listener of listeners.get(event) ?? []) listener(about)
  }
  return { runs, send, listeners }
}

afterEach(() => {
  delete (globalThis as Record<symbol, unknown>)[EDITOR_KEY]
  vi.restoreAllMocks()
})

describe("the words that drive the Spell editor (epic `language` P71)", () => {
  test("each word reaches the editor's driver, saying who asks:  an app, with no click just now", () => {
    const { runs } = fakeEditor()
    core.driveEditor("switchTo", "edit")
    core.driveEditor("open", "Card.spell", 12)
    expect(runs).toEqual([
      ["switchTo", "edit", { editor: false, gesture: false }],
      ["open", "Card.spell", 12, { editor: false, gesture: false }]
    ])
  })

  test("a command the editor won't take says why on the program's console;  nothing throws", () => {
    fakeEditor()
    const warn = vi.spyOn(core.console, "warn").mockImplementation(() => {})
    core.driveEditor("saveDraft")
    expect(warn).toHaveBeenCalledWith("only the editor's own Spell can save a draft")
  })

  test("outside the editor:  nothing, quietly", () => {
    const warn = vi.spyOn(core.console, "warn").mockImplementation(() => {})
    expect(() => core.driveEditor("switchTo", "edit")).not.toThrow()
    const stop = core.whenEditor("entering", () => {}, "edit")
    expect(() => stop()).not.toThrow()
    expect(warn).not.toHaveBeenCalled()
  })

  test("`when entering edit mode` hears only Edit, in any case;  `when inspecting the stock` asks each time", async () => {
    core.resetRuntime()
    const { send } = fakeEditor()
    const heard: string[] = []
    let stock: object = { name: "stock" }
    core.whenEditor("entering", () => heard.push("edit"), "edit")
    core.whenEditor(
      "inspecting",
      () => heard.push("stock"),
      () => stock
    )
    send("entering", "run")
    send("entering", "Edit")
    const before = stock
    stock = { name: "new stock" }
    send("inspecting", before)
    send("inspecting", stock)
    await Promise.resolve()
    expect(heard).toEqual(["edit", "stock"])
  })

  test("stopped with the program:  a new run hears nothing the last one asked for", () => {
    core.resetRuntime()
    const { listeners } = fakeEditor()
    core.whenEditor("showing", () => {}, "inspector")
    expect(listeners.get("showing")?.size).toBe(1)
    core.resetRuntime()
    expect(listeners.get("showing")?.size).toBe(0)
  })
})
