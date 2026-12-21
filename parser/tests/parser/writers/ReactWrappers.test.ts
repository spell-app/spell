import { describe, expect, test } from "vite-plus/test"

import { ReactElements } from "spell/parser/parser/writers/ReactElements"
import { defineOutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { ReactWrappers } from "spell/parser/parser/writers/ReactWrappers"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"

/** A few of Spell UI's elements, as its element list (`custom-elements.json`) has them. */
const MANIFEST = {
  schemaVersion: "2.1.0",
  modules: [
    {
      path: "src/components/ui-dropdown/index.ts",
      declarations: [
        {
          tagName: "ui-dropdown",
          attributes: [
            { name: "placeholder", type: { text: "string" }, fieldName: "placeholder" },
            { name: "open", type: { text: "boolean" }, fieldName: "open" },
            { name: "allow-additions", type: { text: "boolean" }, fieldName: "allowAdditions" },
            { name: "visible", type: { text: "boolean" }, fieldName: "visible" },
            { name: "rounded", type: { text: "boolean" }, default: "true", fieldName: "rounded" }
          ],
          members: [{ kind: "field", name: "options", type: { text: "unknown" } }],
          events: [
            { name: "ui-changed", type: { text: "CustomEvent<{ value: string, item?: TreeItemData }>" } },
            { name: "ui-closing", type: { text: "CustomEvent<{ open: false }>" } }
          ]
        }
      ]
    },
    {
      path: "src/components/ui-comment/index.ts",
      declarations: [
        {
          tagName: "ui-comment",
          attributes: [{ name: "collapsed", type: { text: "boolean" } }],
          contentParts: ["ui-avatar", "ui-content", "ui-author", "ui-description", "ui-comments"]
        },
        { tagName: "ui-comments" }
      ]
    },
    {
      path: "src/components/ui-parts/index.ts",
      declarations: [
        { tagName: "ui-avatar" },
        { tagName: "ui-content" },
        { tagName: "ui-author" },
        { tagName: "ui-description" }
      ]
    },
    {
      path: "src/components/ui-root/index.ts",
      declarations: [
        { tagName: "ui-root", members: [{ kind: "field", name: "appContext", type: { text: "unknown" } }] }
      ]
    }
  ]
}

const ELEMENTS = ReactElements.fromManifest(MANIFEST, "app")

/** The wrappers of `tags`, for React `react`, with `profile`'s settings. */
function wrappers(tags: string[], react: 18 | 19 = 18, profile = SAMPLE_OUTPUT_PROFILE) {
  const notes: string[] = []
  const files = new ReactWrappers(ELEMENTS, profile, react).files(tags, notes)
  return { files, notes }
}

describe("ReactWrappers", () => {
  test("files():  a wrapper per tag and the root's, the shared hooks (React 18) and the token bridge", () => {
    const { files, notes } = wrappers(["ui-dropdown"])
    expect([...files.keys()]).toEqual([
      "components/spell-ui/UiDropdown.tsx",
      "components/spell-ui/UiRoot.tsx",
      "components/spell-ui/useElement.ts",
      "components/spell-ui/spellUiTheme.ts",
      "components/spell-ui/spell-ui.css"
    ])
    expect(notes).toEqual([])
    expect(wrappers(["ui-dropdown"], 19).files.has("components/spell-ui/useElement.ts")).toBe(false)
    expect(wrappers([]).files.size).toBe(0)
  })

  test("React 18:  attributes as attributes, switches written right, properties and events through a ref", () => {
    const code = wrappers(["ui-dropdown"]).files.get("components/spell-ui/UiDropdown.tsx")!
    expect(code).toContain(`import { switchText, useElementEvent, useElementProperty } from "./useElement"`)
    expect(code).toContain(`import "./spellUiTheme"`)
    expect(code).toContain(`import "spell-ui/ui-dropdown"`)
    expect(code).toContain("export type UiDropdownElement = HTMLElement & {\n  options?: unknown\n}")
    expect(code).toContain(
      "export type UiDropdownProps = Omit<HTMLAttributes<HTMLElement>, " +
        `"placeholder" | "open" | "allowAdditions" | "visible" | "rounded" | "options" | "onUiChanged" | "onUiClosing">`
    )
    // a Spell UI type the app can't import is `unknown`;  the DOM's own stay
    expect(code).toContain("  onUiChanged?: (event: CustomEvent<{ value: string, item?: unknown }>) => void")
    expect(code).toContain(`  useElementProperty(ref, "options", options)`)
    expect(code).toContain(`  useElementEvent(ref, "ui-changed", onUiChanged)`)
    expect(code).toContain(`class: className`)
    expect(code).toContain(`open: switchText(open)`)
    expect(code).toContain(`"allow-additions": switchText(allowAdditions)`)
    // a switch whose absence isn't off:  "false" when it's off
    expect(code).toContain(`visible: switchText(visible, true)`)
    expect(code).toContain(`rounded: switchText(rounded, true)`)
  })

  test("React 19:  React sets the properties and hears the events;  the wrapper only names them", () => {
    const code = wrappers(["ui-dropdown"], 19).files.get("components/spell-ui/UiDropdown.tsx")!
    expect(code).not.toContain("useElement")
    expect(code).toContain("export function UiDropdown(")
    expect(code).toContain("  ref?: Ref<UiDropdownElement>")
    expect(code).toContain(`"onui-changed": onUiChanged`)
    expect(code).toContain(`"onui-closing": onUiClosing`)
    expect(code).toContain(`, options, `)
    expect(code).toContain(`"allow-additions": allowAdditions`)
    expect(code).toContain(`rounded: rounded === false ? "false" : rounded`)
    expect(code).toContain("className,")
  })

  test("a prop per content part:  those a content block holds inside <ui-content>, another family's element a child", () => {
    const code = wrappers(["ui-comment"]).files.get("components/spell-ui/UiComment.tsx")!
    expect(code).toContain(`import "spell-ui/ui-comment"\nimport "spell-ui/ui-parts"`)
    expect(code).toContain(
      "  // parts:  each drawn as its own element inside\n  avatar?: ReactNode\n  content?: ReactNode"
    )
    expect(code).not.toContain("comments?: ReactNode")
    expect(code).toContain(
      `avatar && createElement("ui-avatar", null, avatar), (author || description || content) && ` +
        `createElement("ui-content", null, author && createElement("ui-author", null, author), ` +
        `description && createElement("ui-description", null, description), content), children)`
    )
  })

  test("the token bridge:  the app's tokens, and Spell UI's scheme classes following the app's dark class", () => {
    const profile = defineOutputProfile({
      ...SAMPLE_OUTPUT_PROFILE,
      spellUi: { tokens: { "--ui-primary": "hsl(var(--primary))" }, darkClass: "theme-dark" }
    })
    const { files } = wrappers(["ui-comment"], 18, profile)
    expect(files.get("components/spell-ui/spell-ui.css")).toContain(":root {\n  --ui-primary: hsl(var(--primary));\n}")
    const theme = files.get("components/spell-ui/spellUiTheme.ts")!
    expect(theme).toContain(`import "./spell-ui.css"`)
    expect(theme).toContain(`root.classList.contains("theme-dark")`)
    expect(theme).toContain(`root.classList.toggle("ui-dark", isDark)`)
    expect(theme).toContain(`root.classList.toggle("ui-light", !isDark)`)
  })

  test("a wrapper module outside the app's aliases, or a tag Spell UI doesn't have:  not written, and said", () => {
    const profile = defineOutputProfile({
      ...SAMPLE_OUTPUT_PROFILE,
      ui: { ...SAMPLE_OUTPUT_PROFILE.ui, comment: { element: "ui-comment", wrapper: "lib/UiComment" } }
    })
    const { files, notes } = wrappers(["ui-dropdown", "ui-comment", "ui-dial"], 18, profile)
    expect(files.has("components/spell-ui/UiDropdown.tsx")).toBe(true)
    expect(notes).toEqual([
      "<ui-comment>'s wrapper isn't written:  its module, lib/UiComment, isn't under an alias of the app's",
      "<ui-dial> isn't in Spell UI's element list:  its wrapper isn't written"
    ])
  })

  test("setup():  the Vite settings and <ui-root appContext> the app's shell needs", () => {
    const setup = new ReactWrappers(ELEMENTS, SAMPLE_OUTPUT_PROFILE, 18).setup().join("\n")
    expect(setup).toContain('resolve: { dedupe: ["solid-js", "@solidjs/web"] }')
    expect(setup).toContain("manualChunks")
    expect(setup).toContain(`import { UiRoot } from "@/components/spell-ui/UiRoot"`)
    expect(setup).toContain("<UiRoot appContext={{ ... }}>")
  })
})
