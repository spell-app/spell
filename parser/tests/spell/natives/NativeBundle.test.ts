import { readFileSync } from "fs"
import { resolve } from "path"
import { describe, expect, test } from "vite-plus/test"

import { codeFileAsJavascript, codeFileBundledSync, importsByPath } from "spell/parser/spell/node/buildTsx"

/**
 * A `call native` code file that imports other files by a relative path, as a runner gets it:  bundled with them
 * (`codeFileAsJavascript()` given its path), as a runner links it in from a `blob:` URL, where a relative import has
 * nothing to resolve against.
 * - The made-up Greeter project beside this file:  `greeter/greeter.ts` imports its sibling `greeter/words.ts`, and
 *   `measure/measure.ts`, from another project's folder.
 */

/** A file beside this test, its path and its text. */
function file(name: string): { path: string; code: string } {
  const path = resolve(import.meta.dirname, name)
  return { path, code: readFileSync(path, "utf8") }
}

/** `javascript`'s exports, run as an ES module of its own, with nothing beside it to import. */
async function run(javascript: string): Promise<Record<string, (...args: unknown[]) => unknown>> {
  return import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`)
}

describe("a code file bundled with what it imports", () => {
  test("its sibling and a file in another project's folder go in with it:  no relative import is left, and it runs", async () => {
    const { path, code } = file("greeter/greeter.ts")
    const javascript = await codeFileAsJavascript(code, { filename: "greeter.ts", path })
    expect(javascript).not.toMatch(/from\s*["']\.{1,2}\//)
    expect(javascript).not.toMatch(/: string/)
    const greeter = await run(javascript)
    expect(greeter.greet!("ada")).toBe("Hello, Ada!")
    expect(greeter.greetingLength!("ada")).toBe(11)
  })

  test("what it's handed is what's bundled, so an unsaved draft runs;  its imports come from disk", async () => {
    const { path } = file("greeter/greeter.ts")
    const draft = 'import { HELLO } from "./words"\nexport const shouted = (): string => HELLO.toUpperCase()\n'
    const greeter = await run(await codeFileAsJavascript(draft, { filename: "greeter.ts", path }))
    expect(greeter.shouted!()).toBe("HELLO")
  })

  test("a package imported by name stays an import:  the runner resolves those", async () => {
    const { path } = file("greeter/greeter.ts")
    const code =
      'import { HELLO } from "./words"\nimport { core } from "@spell/core"\nexport const hi = () => [HELLO, core]\n'
    const javascript = await codeFileAsJavascript(code, { filename: "greeter.ts", path })
    expect(javascript).toMatch(/from\s*["']@spell\/core["']/)
    expect(javascript).toContain('"hello"')
  })

  test("an import that isn't there is an error naming it", async () => {
    const { path } = file("greeter/greeter.ts")
    await expect(
      codeFileAsJavascript('import { gone } from "./missing"\nexport const x = gone\n', {
        filename: "greeter.ts",
        path
      })
    ).rejects.toThrow(/missing/)
  })

  test("written beside a compiled program, the same, at once", async () => {
    const { path, code } = file("greeter/greeter.ts")
    const greeter = await run(codeFileBundledSync(code, path))
    expect(greeter.greet!("bo")).toBe("Hello, Bo!")
  })

  test("without its path, its types are taken out, as before:  a file that imports nothing needs no more", async () => {
    const { code } = file("measure/measure.ts")
    const measure = await run(await codeFileAsJavascript(code, { filename: "measure.ts" }))
    expect(measure.lengthOf!("hello")).toBe(5)
  })

  test("which code files import another by a relative path", () => {
    expect(importsByPath(file("greeter/greeter.ts").code)).toBe(true)
    expect(importsByPath(file("measure/measure.ts").code)).toBe(false)
    expect(importsByPath(file("clipboard/clipboard.ts").code)).toBe(false)
    expect(importsByPath('export { greet } from "../greeter/greeter.ts"')).toBe(true)
    expect(importsByPath('const words = await import("./words")')).toBe(true)
    expect(importsByPath('import { core } from "@spell/core"')).toBe(false)
  })
})
