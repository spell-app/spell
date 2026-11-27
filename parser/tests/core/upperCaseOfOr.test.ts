import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { describe, test, expect, vi, beforeAll, afterAll } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core } from "spell/parser/core"
import type { Drawing } from "spell/parser/core/drawing"
import { parseSpellProject, registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * `(a or b) as upper case` (epic `language` P69, bug 2):  javascript refuses `a || b ?? ""`, so the `or` is written in
 * parentheses, `(a || b).toLocaleUpperCase()`.
 * - Two texts joined by `or` are text (`kindOf()`):  the short form.
 * - An `or` the writer can't tell is text keeps the long form, `${(a || b) ?? ""}`:  in parentheses too.
 */
describe("(a or b) as upper case", () => {
  const CARD = [
    'a "card" is a view:',
    '\tits "status" is text',
    "\tto draw it:",
    '\t\t<text>{(its status or "unknown") as upper case}</text>',
    'set x to ("a" or "b") as upper case',
    'set card to a new card with status = ""'
  ]

  /** What `lines` compile to, with no errors. */
  function compiled(lines: string[]): string {
    const [file] = parseSpellProject([{ path: "/Card.spell", contents: lines.join("\n") }]).files
    expect(file!.errors).toEqual([])
    return file!.compiled
  }

  test("compiles to javascript that runs, to the first side in capitals", () => {
    const code = compiled(['set x to ("a" or "b") as upper case'])
    expect(code).toContain('export const x = ("a" || "b").toLocaleUpperCase()')
    // oxlint-disable-next-line no-implied-eval -- running the compiled line is the test
    expect(new Function(`${code.replace(/^export /gm, "")}\nreturn x`)()).toBe("A")
  })

  describe("in a view's drawing", () => {
    let page: ReturnType<typeof parseHTML>
    let dispose: (() => void) | undefined

    beforeAll(() => {
      registerTestComponentPack()
      page = parseHTML("<!doctype html><html><head></head><body></body></html>")
      for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent"]) {
        vi.stubGlobal(name, page[name as keyof typeof page])
      }
      useSolid({ createSignal, getObserver, flush })
    })

    afterAll(() => {
      dispose?.()
      vi.unstubAllGlobals()
    })

    test("an empty status draws UNKNOWN;  a status draws in capitals", () => {
      const { card } = runSpellFiles([{ path: "/Card.spell", contents: CARD.join("\n") }])("card") as {
        card: { status: string; draw(): Drawing }
      }
      const element = page.document.createElement("div")
      page.document.body.appendChild(element)
      dispose = render(() => card.draw(), element)
      core.flush()
      expect(element.textContent).toBe("UNKNOWN")
      card.status = "done"
      core.flush()
      expect(element.textContent).toBe("DONE")
    })
  })
})
