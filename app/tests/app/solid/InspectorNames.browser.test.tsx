import { beforeAll, describe, expect, test } from "vite-plus/test"

import type { SpellRuntime } from "spell/app/app/runner"
import { editor } from "spell/app/app/editor"
import { Inspector } from "spell/app/app/solid"

/**
 * The Inspector's names for things (`Inspector.nameOf()`, `thingLabel()`), with a program running:
 * a name that waits is shown once it's in, never fetched for a label (epic `spell-main` I27).
 * - The things' getters wait as a program's do, on the runtime the editor runs programs on (`editor.loadRuntime()`).
 * - In the browser, as the other Inspector tests.
 */

/** The runtime's core:  what a running program's getters wait on. */
let core: SpellRuntime["core"]

beforeAll(async () => {
  core = (await editor.loadRuntime()).core
})

/** A screen named from a data place's rows, as a program compiles `its "name" is the row's name`:  it waits. */
class SystemScreen {
  /** How many times its name was fetched. */
  fetches = 0

  get name(): string {
    return core.waitedValue(this, "name", () => {
      this.fetches++
      return new Promise<string>(() => undefined)
    })
  }
}

/** A screen whose name fails as it's worked out. */
class BrokenScreen {
  get name(): string {
    throw new Error("no rows")
  }
}

describe("a thing's name, for its row and its title", () => {
  test("a name that waits:  never fetched for the label, which is its type alone meanwhile", () => {
    const screen = new SystemScreen()
    expect(Inspector.nameOf(screen, [])).toBe("")
    expect(Inspector.thingLabel(screen, "", null)).toBe("System Screen")
    expect(screen.fetches).toBe(0)
  })

  test("a name that fails:  none, the label its type", () => {
    expect(Inspector.thingLabel(new BrokenScreen(), "", null)).toBe("Broken Screen")
  })

  test("a plain name:  as it is", () => {
    class NamedScreen {
      name = "SJC"
    }
    expect(Inspector.thingLabel(new NamedScreen(), "", null)).toBe('Named Screen "SJC"')
  })
})
