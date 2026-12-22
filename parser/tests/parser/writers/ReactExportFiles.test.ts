import { describe, expect, test } from "vite-plus/test"

import {
  ReactExportFiles,
  type ComponentFacts,
  featureFolderFor,
  hooksIn,
  readsIn,
  relativeModule,
  wordsOf
} from "spell/parser/parser/writers/ReactExportFiles"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"

/** `ReactExportFiles`:  the export's own files and paths, on the sample profile's layout. */

const LAYOUT = new ReactExportFiles(SAMPLE_OUTPUT_PROFILE, "cards")

/** A feature's `api.ts`, as `ReactData` ends one. */
const API = `export const cardsApi = deskApi.injectEndpoints({
  endpoints: (builder) => ({
    getCards: builder.query<Card[], void>({
      query: () => "/cards"
    }),
    addCard: builder.mutation<Card, Omit<Card, "id">>({
      query: (body) => ({ url: "/cards", method: "POST", body })
    })
  })
})

export const {
  useGetCardsQuery,
  useAddCardMutation
} = cardsApi
`

/** The export's files a page's test reads:  its api.ts and types.ts. */
const FILES = new Map([
  ["features/cards/api.ts", API],
  [
    "features/cards/types.ts",
    "export type Card = {\n  id: number\n  name: string\n  done: boolean\n  notes?: string[]\n}\n"
  ]
])

describe("ReactExportFiles", () => {
  test("finds the pages among the files by the profile's page path, each its component's name", () => {
    const files = new Map([
      ["features/cards/pages/Deck.tsx", ""],
      ["features/cards/components/CardItem.tsx", ""],
      ["features/other/pages/Elsewhere.tsx", ""]
    ])
    expect(LAYOUT.pagesIn(files)).toEqual([{ name: "Deck", path: "features/cards/pages/Deck.tsx" }])
  })

  test("a page's test mocks every hook of the feature's api.ts, each read answering made-up things, and draws the page in a router", () => {
    const page = { name: "Deck", path: "features/cards/pages/Deck.tsx" }
    expect(LAYOUT.testPathFor(page)).toBe("features/cards/pages/Deck.verify.test.tsx")
    const test = LAYOUT.pageTest(page, FILES)
    expect(test).toContain(`import Deck from "./Deck"`)
    expect(test).toContain(
      `const CARDS = [{ id: 1, name: "Card name 1", done: true }, { id: 2, name: "Card name 2", done: false }]`
    )
    expect(test).toContain(`  useGetCardsQuery: vi.fn(),`)
    expect(test).toContain(
      `  hooks.useGetCardsQuery.mockReturnValue({ data: CARDS, isLoading: false, error: undefined })`
    )
    expect(test).toContain(
      `  hooks.useAddCardMutation.mockReturnValue([writes.useAddCardMutation, { isLoading: false }])`
    )
    expect(test).toContain(`vi.mock("../api", () => hooks)`)
    expect(test).toContain("render(<MemoryRouter><Deck /></MemoryRouter>)")
    expect(test).toContain(`  it("draws while its data loads", () => {
    hooks.useGetCardsQuery.mockReturnValue({ data: undefined, isLoading: true })`)
  })

  test("a page's test checks what a person does (J22), from what the writer saw:  what it shows, a tick, a click", () => {
    const page = { name: "Deck", path: "features/cards/pages/Deck.tsx" }
    const facts = new Map<string, ComponentFacts>([
      [
        "Deck",
        {
          uses: ["CardItem"],
          shows: [],
          does: [
            { kind: "fill", name: "Name" },
            { kind: "click", name: "Add", write: "useAddCardMutation", withId: false }
          ]
        }
      ],
      [
        "CardItem",
        {
          uses: [],
          shows: ["Card"],
          does: [
            { kind: "tick", type: "Card", nameField: "name", field: "done", write: "useAddCardMutation", withId: false }
          ]
        }
      ]
    ])
    const test = LAYOUT.pageTest(page, FILES, facts)
    expect(test).toContain(`import userEvent from "@testing-library/user-event"`)
    expect(test).toContain(`  it("shows the cards it reads", () => {
    draw()
    expect(shown(CARDS[0]!)).toBe(true)`)
    expect(test).toContain(`    await user.type(screen.getByRole("textbox", { name: "Name" }), "Something new")
    await user.click(screen.getAllByRole("button", { name: "Add" })[0]!)
    expect(writes.useAddCardMutation).toHaveBeenCalled()`)
    expect(test).toContain(`    await user.click(screen.getByRole("checkbox", { name: CARDS[0]!.name }))`)
    expect(test).toContain(`expect.objectContaining({ id: CARDS[0]!.id, done: !CARDS[0]!.done })`)
  })

  test("a page's test mocks the app's own hooks the export reuses, from their module, and says its DOM when the profile asks", () => {
    const page = { name: "Deck", path: "features/cards/pages/Deck.tsx" }
    const files = new Map([
      [page.path, `import { useCardsQuery } from "@/services/api"\nimport { useGetCardsQuery } from "../api"\n`],
      ["features/cards/components/CardItem.tsx", `import { useCardQuery, deskApi } from "@/services/api"\n`]
    ])
    const reusing = LAYOUT.pageTest(page, files)
    expect(reusing).not.toContain("@vitest-environment")
    expect(reusing).toContain(`// every data hook the page reads through, mocked
const hooks = vi.hoisted(() => ({
  useCardsQuery: vi.fn(),
  useCardQuery: vi.fn(),
}))
vi.mock("@/services/api", () => hooks)`)
    expect(reusing).not.toContain(`vi.mock("../api"`)
    expect(reusing).toContain(
      `  hooks.useCardsQuery.mockReturnValue({ data: undefined, isLoading: false, error: undefined })`
    )
    // with hooks of the feature's own too:  both modules mocked
    const both = LAYOUT.pageTest(page, new Map([...FILES, ...files]))
    expect(both).toContain(`vi.mock("../api", () => hooks)\nvi.mock("@/services/api", () => hooks)`)
    const saying = new ReactExportFiles(
      {
        ...SAMPLE_OUTPUT_PROFILE,
        app: { ...SAMPLE_OUTPUT_PROFILE.app, test: { ...SAMPLE_OUTPUT_PROFILE.app.test, saysEnvironment: true } }
      },
      "cards"
    )
    expect(saying.pageTest(page, FILES).split("\n")[0]).toBe(
      `// @vitest-environment ${SAMPLE_OUTPUT_PROFILE.app.test.environment}`
    )
  })

  test("a page drawing a component whose map stubs globals (`testStubs`):  each stubbed before each test, once", () => {
    const layout = new ReactExportFiles(
      {
        ...SAMPLE_OUTPUT_PROFILE,
        ui: {
          ...SAMPLE_OUTPUT_PROFILE.ui,
          "split-panel": {
            component: "PaneGroup",
            from: "@/components/ui/panes",
            testStubs: { ResizeObserver: "vi.fn()" }
          }
        }
      },
      "cards"
    )
    const page = { name: "Deck", path: "features/cards/pages/Deck.tsx" }
    const drawing = new Map([
      [page.path, `<PaneGroup direction="horizontal" />`],
      ["features/cards/components/CardItem.tsx", `<PaneGroup direction="vertical" />`]
    ])
    const test = layout.pageTest(page, drawing)
    expect(test).toContain(`import { beforeEach, describe, expect, it, vi } from "vitest"`)
    expect(test).toContain(`  beforeEach(() => {\n    vi.stubGlobal("ResizeObserver", vi.fn())\n  })`)
    expect(test.match(/stubGlobal/g)).toHaveLength(1)
    // a page not drawing it:  none
    expect(layout.pageTest(page, new Map())).not.toContain("stubGlobal")
  })

  test("a page that reads nothing gets the same test, with no mocks", () => {
    const test = LAYOUT.pageTest({ name: "Deck", path: "features/cards/pages/Deck.tsx" }, new Map())
    expect(test).not.toContain("vi.mock")
    expect(test).toContain(`import { describe, expect, it } from "vitest"`)
  })

  test("a file's module goes through the alias reaching furthest into its path;  an index file is its folder", () => {
    const layout = new ReactExportFiles(
      {
        ...SAMPLE_OUTPUT_PROFILE,
        app: { ...SAMPLE_OUTPUT_PROFILE.app, aliases: { "@/": "", "@features/": "features/" } }
      },
      "cards"
    )
    expect(layout.moduleFor("features/cards/pages/Deck.tsx")).toBe("@features/cards/pages/Deck")
    expect(layout.moduleFor("services/api/index.ts")).toBe("@/services/api")
  })

  test("names:  a project's feature folder and words, a module from a file", () => {
    expect(featureFolderFor("PublicServers")).toBe("public-servers")
    expect(featureFolderFor("JSONData")).toBe("json-data")
    expect(featureFolderFor("my project")).toBe("my-project")
    expect(wordsOf("JsonPlaceholder")).toEqual(["Json", "Placeholder"])
    expect(hooksIn(API)).toEqual(["useGetCardsQuery", "useAddCardMutation"])
    expect(readsIn(API)).toEqual(new Map([["useGetCardsQuery", { type: "Card", list: true }]]))
    expect(relativeModule("features/cards/pages/Deck.verify.test.tsx", "features/cards/api.ts")).toBe("../api")
  })
})
