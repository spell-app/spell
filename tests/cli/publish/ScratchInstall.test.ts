import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, test } from "vite-plus/test"

import { KIT_ROOT } from "spell/cli/findCheckout"
import { guidesMissing, solidFolders } from "spell/cli/publish"

/** `guidesMissing()`:  what the scratch install checks of the packed plugin's own guides (epic `epic-engine` P79). */
describe("guidesMissing()", () => {
  const top = mkdtempSync(join(tmpdir(), "guides-missing-"))
  afterAll(() => rmSync(top, { recursive: true, force: true }))
  const put = (file: string) => {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, "<p>guide</p>\n")
  }

  test("lists each page of the guides folder the install doesn't hold, by its path in it;  pictures aren't pages", () => {
    const source = join(top, "source")
    const installed = join(top, "installed")
    for (const page of ["tour/tour.html", "airplane.html", "agents.html"]) put(join(source, page))
    put(join(source, "tour", "images", "a.png"))
    put(join(installed, "airplane.html"))
    expect(guidesMissing(source, installed)).toEqual(["agents.html", "tour/tour.html"])
    put(join(installed, "agents.html"))
    put(join(installed, "tour", "tour.html"))
    expect(guidesMissing(source, installed)).toEqual([])
    expect(guidesMissing(join(top, "none"), installed)).toEqual([])
  })

  test("finds the epic plugin's real guides:  an install holding none misses every one", () => {
    expect(guidesMissing(join(KIT_ROOT, "epic", "guides"), join(top, "empty"))).toEqual([
      "airplane.html",
      "background-agents.html",
      "plan-docs/plan-docs.html"
    ])
  })
})

/** `solidFolders()`:  how the scratch Solid app tells one Solid in its built page from two (epic `solid-2-final` P24). */
describe("solidFolders()", () => {
  test("each Solid package's folder, from the path above each module of an unminified build", () => {
    const one = [
      "// ../node_modules/@solidjs/signals/dist/prod/core/owner.js\nlet a\n// ../node_modules/solid-js/dist/solid.js\n",
      "// ../node_modules/@solidjs/web/dist/web.js\n// main.js\n"
    ]
    expect(solidFolders(one)).toEqual({
      "solid-js": new Set(["../node_modules/solid-js"]),
      "@solidjs/web": new Set(["../node_modules/@solidjs/web"]),
      "@solidjs/signals": new Set(["../node_modules/@solidjs/signals"])
    })
  })

  test("a second copy, nested under a package, is a second folder;  a package not used, none", () => {
    const two = [
      "// ../node_modules/solid-js/dist/solid.js\n// ../node_modules/spell-ui/node_modules/solid-js/dist/solid.js\n"
    ]
    const folders = solidFolders(two)
    expect([...folders["solid-js"]!]).toEqual([
      "../node_modules/solid-js",
      "../node_modules/spell-ui/node_modules/solid-js"
    ])
    expect(folders["@solidjs/web"]!.size).toBe(0)
  })
})
