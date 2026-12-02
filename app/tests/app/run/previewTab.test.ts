import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { isPreviewTab, previewUrlFor } from "spell/app/app/run/previewTab"

/**
 * A tab the editor's Preview opened (epic `editor` I327):  the run page's address with `?preview`, taken off as the
 * page starts and noted in the tab's session storage.
 */

/** A page at `url`, its history and session storage, for `isPreviewTab()`:  answers where `replaceState()` sent it. */
function pageAt(url: string, stored: Record<string, string> = {}) {
  const { pathname, search, hash } = new URL(url, "http://localhost")
  const replaced: string[] = []
  vi.stubGlobal("location", { pathname, search, hash })
  vi.stubGlobal("history", { state: null, replaceState: (_: unknown, __: string, to: string) => replaced.push(to) })
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => stored[key] ?? null,
    setItem: (key: string, value: string) => (stored[key] = value)
  })
  return { replaced, stored }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("previewUrlFor()", () => {
  test("adds ?preview, after the site's own query, before its hash", () => {
    expect(previewUrlFor("/run/@spell/examples/StarWarsSite")).toBe("/run/@spell/examples/StarWarsSite?preview")
    expect(previewUrlFor("/run/a/films?order=-name#record/1")).toBe("/run/a/films?order=-name&preview#record/1")
  })
})

describe("isPreviewTab()", () => {
  test("?preview:  a preview, the query taken off, the site's own kept, the tab noted", () => {
    const { replaced, stored } = pageAt("/run/a/films?order=-name&preview#record/1")
    expect(isPreviewTab()).toBe(true)
    expect(replaced).toEqual(["/run/a/films?order=-name#record/1"])
    expect(Object.values(stored)).toEqual(["yes"])
  })

  test("?preview alone:  the address left with no query", () => {
    const { replaced } = pageAt("/run/a?preview")
    expect(isPreviewTab()).toBe(true)
    expect(replaced).toEqual(["/run/a"])
  })

  test("a tab noted before, reloaded:  a preview, the address untouched", () => {
    const first = pageAt("/run/a?preview")
    isPreviewTab()
    const { replaced } = pageAt("/run/a/films", first.stored)
    expect(isPreviewTab()).toBe(true)
    expect(replaced).toEqual([])
  })

  test("any other run page:  not a preview, its query as it was", () => {
    const { replaced } = pageAt("/run/a/films?previewed=1")
    expect(isPreviewTab()).toBe(false)
    expect(replaced).toEqual([])
  })
})
