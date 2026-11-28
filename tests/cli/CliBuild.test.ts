import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, test } from "vite-plus/test"

import { CLI_BUILD_FOLDER, CliBuild } from "spell/cli/CliBuild"

/** A made-up kit:  a command line importing a peer, and one folder with a command list. */
const KIT = realpathSync(mkdtempSync(join(tmpdir(), "spell-cli-build-")))
afterAll(() => rmSync(KIT, { recursive: true, force: true }))

write("package.json", JSON.stringify({ name: "spell", workspaces: ["app"] }))
write("src/cli/main.ts", `import { where } from "./peer"\nexport const answer: string = where()\n`)
write("src/cli/peer.ts", `export function where(): string {\n  return import.meta.url\n}\n`)
write("app/package.json", JSON.stringify({ name: "spell-app", spell: { commands: "./src/cli/commands.ts" } }))
write("app/src/cli/commands.ts", `export default { names: ["hello"] as string[] }\n`)

/** Write `text` to `path`, from the made-up kit. */
function write(path: string, text: string): void {
  mkdirSync(dirname(join(KIT, path)), { recursive: true })
  writeFileSync(join(KIT, path), text)
}

describe("CliBuild", () => {
  test("builds each file the command line reaches on its own, current until one of them changes", async () => {
    const build = new CliBuild(KIT)
    expect(build.status()).toEqual({ state: "missing" })
    const record = await build.build()
    expect(Object.values(record.entries).sort()).toEqual([
      "app/src/cli/commands.mjs",
      "src/cli/main.mjs",
      "src/cli/peer.mjs"
    ])
    expect(record.inputs).toContain(join(KIT, "app", "package.json"))
    expect(build.status().state).toBe("current")

    // it runs with no help, and a file keeps its own `import.meta.url`
    const main = join(KIT, CLI_BUILD_FOLDER, record.build, "src/cli/main.mjs")
    expect(readFileSync(main, "utf8")).toContain(`from "./peer.mjs"`)
    const { answer } = (await import(pathToFileURL(main).href)) as { answer: string }
    expect(answer).toBe(pathToFileURL(join(KIT, "src/cli/peer.ts")).href)

    const later = new Date(Date.now() + 5000)
    utimesSync(join(KIT, "src/cli/peer.ts"), later, later)
    expect(build.status()).toMatchObject({ state: "stale", changed: "src/cli/peer.ts" })
  })
})
