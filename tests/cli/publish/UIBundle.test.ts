import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, test } from "vite-plus/test"

import { UIBundle } from "spell/cli/publish"

/**
 * `UIBundle`'s published `package.json` and docs, on a made-up kit:  a root `package.json` and `LICENSE`, and a `ui/`
 * folder of its own with only a README (epic `solid-2-final` P24).
 */
const ROOT = mkdtempSync(join(tmpdir(), "spell-fake-ui-bundle-"))
afterAll(() => rmSync(ROOT, { recursive: true, force: true }))

const KIT = {
  name: "spell",
  version: "1.0.0",
  repository: "https://example.com/spell",
  dependencies: { "solid-js": "2.0.4", "@solidjs/web": "2.0.4", marked: "^18.0.0" },
  spellPublish: { peerRanges: { "solid-js": "^2.0.4", "@solidjs/web": "^2.0.4" } }
}
const UI = {
  name: "spell-ui",
  version: "1.0.0",
  license: "MIT",
  dependencies: { spell: "workspace:*", marked: "^18.0.0" }
}

write("package.json", JSON.stringify(KIT))
write("LICENSE", "MIT License\n")
write("README.md", "# the kit\n")
write("ui/package.json", JSON.stringify(UI))
write("ui/README.md", "# spell-ui\n")
mkdirSync(join(ROOT, "stage"), { recursive: true })

const bundle = new UIBundle(
  { name: UI.name, root: join(ROOT, "ui"), manifest: UI, settings: {} },
  join(ROOT, "stage"),
  "2.0.0"
)

describe("UIBundle", () => {
  test("Solid as a peer at the kit's peerRanges, not its exact pin;  spell built in, not a dependency", () => {
    const manifest = bundle.manifest()
    expect(manifest.peerDependencies).toEqual({ "solid-js": "^2.0.4", "@solidjs/web": "^2.0.4" })
    expect(manifest.dependencies).toEqual({ marked: "^18.0.0" })
  })

  test("its docs:  the folder's own README, and the kit's LICENSE, as the folder has none;  never the kit's README", () => {
    expect([...bundle.docFiles()]).toEqual([
      ["README.md", join(ROOT, "ui", "README.md")],
      ["LICENSE", join(ROOT, "LICENSE")]
    ])
  })
})

describe("UIBundle's element list", () => {
  test("`stage()` copies the checkout's custom-elements.json, and the manifest names it under `customElements`", async () => {
    write("ui/dist/index.js", "export {}\n")
    write("ui/docs/__data/custom-elements.json", '{"schemaVersion":"2.1.0","modules":[]}\n')
    bundle.skipBuild = true
    await bundle.stage()
    expect(readFileSync(join(ROOT, "stage", "custom-elements.json"), "utf8")).toContain("schemaVersion")
    expect(bundle.manifest().customElements).toBe("./custom-elements.json")
    expect(bundle.manifest().files).toContain("custom-elements.json")
  })
})

/** Write `text` to `path` under the made-up kit. */
function write(path: string, text: string): void {
  mkdirSync(dirname(join(ROOT, path)), { recursive: true })
  writeFileSync(join(ROOT, path), text)
}
