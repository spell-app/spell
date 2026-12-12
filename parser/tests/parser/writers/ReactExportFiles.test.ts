import { describe, expect, test } from "vite-plus/test"

import {
  ReactExportFiles,
  featureFolderFor,
  hooksIn,
  relativeModule,
  wordsOf
} from "spell/parser/parser/writers/ReactExportFiles"
import { SAMPLE_REACT_PROFILE } from "spell/parser/parser/writers/SampleReactProfile"

/** `ReactExportFiles`:  the export's own files and paths, on the sample profile's layout. */

const LAYOUT = new ReactExportFiles(SAMPLE_REACT_PROFILE, "cards")

/** A feature's `api.ts`, as `ReactData` ends one. */
const API = `export const cardsApi = deskApi.injectEndpoints({ endpoints: (builder) => ({}) })

export const {
  useGetCardsQuery,
  useAddCardMutation
} = cardsApi
`

describe("ReactExportFiles", () => {
  test("finds the pages among the files by the profile's page path, each its component's name", () => {
    const files = new Map([
      ["features/cards/pages/Deck.tsx", ""],
      ["features/cards/components/CardItem.tsx", ""],
      ["features/other/pages/Elsewhere.tsx", ""]
    ])
    expect(LAYOUT.pagesIn(files)).toEqual([{ name: "Deck", path: "features/cards/pages/Deck.tsx" }])
  })

  test("a page's test mocks every hook of the feature's api.ts and draws the page in a router", () => {
    const page = { name: "Deck", path: "features/cards/pages/Deck.tsx" }
    expect(LAYOUT.testPathFor(page)).toBe("features/cards/pages/Deck.verify.test.tsx")
    const test = LAYOUT.pageTest(page, new Map([["features/cards/api.ts", API]]))
    expect(test).toContain(`import Deck from "./Deck"`)
    expect(test).toContain(`useGetCardsQuery: vi.fn(() => ({ data: undefined, isLoading: true })),`)
    expect(test).toContain(`useAddCardMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),`)
    expect(test).toContain(`vi.mock("../api", () => hooks)`)
    expect(test).toContain("render(<MemoryRouter><Deck /></MemoryRouter>)")
  })

  test("a page that reads nothing gets the same test, with no mocks", () => {
    const test = LAYOUT.pageTest({ name: "Deck", path: "features/cards/pages/Deck.tsx" }, new Map())
    expect(test).not.toContain("vi.mock")
    expect(test).toContain(`import { describe, expect, it } from "vitest"`)
  })

  test("a file's module goes through the alias reaching furthest into its path;  an index file is its folder", () => {
    const layout = new ReactExportFiles(
      {
        ...SAMPLE_REACT_PROFILE,
        app: { ...SAMPLE_REACT_PROFILE.app, aliases: { "@/": "", "@features/": "features/" } }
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
    expect(relativeModule("features/cards/pages/Deck.verify.test.tsx", "features/cards/api.ts")).toBe("../api")
  })
})
