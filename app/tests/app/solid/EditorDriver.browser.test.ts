import { afterEach, describe, expect, test } from "vite-plus/test"
import { flush } from "solid-js"

import { LineNumbers } from "spell/app/app/solid"
import { EditorDriver } from "spell/app/app/solid/EditorDriver"

/**
 * What the words that drive the editor do (`EditorDriver`, epic `language` P71):
 * who may use each, and the events it sends, whoever changed what shows.
 */

/** Undo for each test. */
const cleanups: (() => void)[] = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
})

describe("EditorDriver", () => {
  test("on the page, by its global symbol, where the core finds it", () => {
    const driver = EditorDriver.install()
    expect((globalThis as Record<symbol, unknown>)[Symbol.for("spell:editor")]).toBe(driver)
    expect(EditorDriver.install()).toBe(driver)
  })

  test("an app's own Spell:  only what shows, only just after a click;  the editor's own Spell:  anything", () => {
    const driver = EditorDriver.install()
    const app = { editor: false, gesture: true }
    expect(driver.run("saveDraft", [], app)).toMatch(/saveDraft.*\n.*only show/)
    expect(driver.run("restartApp", [], app)).toMatch(/restartApp/)
    expect(driver.run("hide", ["lineNumbers"], { editor: false, gesture: false })).toMatch(/just after a click/)
    expect(driver.run("noSuchCommand", [], { editor: true, gesture: false })).toMatch(/no command "noSuchCommand"/)
    const wasShowing = LineNumbers.isShowing
    cleanups.push(() => {
      if (LineNumbers.isShowing !== wasShowing) LineNumbers.toggle()
    })
    expect(driver.run("toggle", ["lineNumbers"], app)).toBeUndefined()
    flush()
    expect(LineNumbers.isShowing).toBe(!wasShowing)
  })

  test("a toggle sends the show or the hide it did;  `show` never hides", () => {
    const driver = EditorDriver.install()
    const heard: string[] = []
    cleanups.push(driver.on("showing", (panel) => heard.push(`showing ${String(panel)}`)))
    cleanups.push(driver.on("hiding", (panel) => heard.push(`hiding ${String(panel)}`)))
    const wasShowing = LineNumbers.isShowing
    cleanups.push(() => {
      if (LineNumbers.isShowing !== wasShowing) LineNumbers.toggle()
    })
    flush()
    driver.do("toggle", ["lineNumbers"])
    flush()
    driver.do("toggle", ["lineNumbers"])
    flush()
    driver.do("show", ["lineNumbers"])
    flush()
    driver.do("show", ["lineNumbers"])
    flush()
    const first = wasShowing ? "hiding" : "showing"
    const second = wasShowing ? "showing" : "hiding"
    expect(heard).toEqual(
      wasShowing
        ? [`${first} lineNumbers`, `${second} lineNumbers`]
        : [`${first} lineNumbers`, `${second} lineNumbers`, "showing lineNumbers"]
    )
  })
})
