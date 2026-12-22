import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test"

import {
  endpointsInText,
  exportToReact,
  loadProfile,
  partsFor,
  reactVersionOf,
  type ReactExportSource
} from "spell/parser/cli/reactExport"
import { ReactShellPatch, ShellPage } from "spell/parser/cli/reactShellPatch"
import type { OutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"
import { parseSpellProject } from "spell/parser/spell/test"

/**
 * `spell react export`'s work, on the sample profile, into a temp app folder:  written, exported again over a hand edit
 * (merged), a clash, a deleted file;  one page of several;  the shell patch;  the checks, run by a stand-in.
 */

/** A thing, kept in a page. */
const CARD = `a "card" is a thing
	its "name" is text
	its "score" is a number
`

/** A page that holds cards. */
const DECK_PAGE = `a "deck page" is a thing
	its "search" is text
	its "cards" is a list of cards

	to clear it
		set its search to ""
`

/** Another page, in a file of its own. */
const HAND_PAGE = `a "hand page" is a thing
	its "card" is a card
`

/** The app's shell, as a small app writes it. */
const SHELL = {
  "app/routes.ts": `export const ROUTES = {
  home: "/",
  work: {
    tickets: "/work/tickets",
  },
} as const;
`,
  "app/Router.tsx": `import { lazy } from "react";

const Tickets = lazy(() => import("@/features/tickets/pages/Tickets"));

export const routes = [
  { path: ROUTES.work.tickets, element: page(<Tickets />) },
];
`,
  "components/Layout/navSections.ts": `export const navSections = [
  { title: "Work", items: [{ title: "Tickets", icon: Ticket, path: ROUTES.work.tickets }] },
];
`,
  "components/Layout/breadcrumb.ts": `export const breadcrumbs = [
  ["/work/tickets", "Work > Tickets"],
];
`
}

/** The sample profile, with the app's checks. */
const PROFILE = {
  ...SAMPLE_OUTPUT_PROFILE,
  checks: { typecheck: "tsc --noEmit", lint: "eslint {files}", test: "vitest run {files}" }
} as OutputProfile

let folder: string
let app: string
let out: string
let src: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "react-export-"))
  app = join(folder, "app")
  out = join(folder, "out")
  src = join(app, PROFILE.app.src)
  for (const [path, text] of Object.entries(SHELL)) write(join(src, path), text)
  write(join(app, "acme-desk", "package.json"), "{}")
})

afterEach(() => rmSync(folder, { recursive: true, force: true }))

/** `text` into `file`, its folder made. */
function write(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

/** The project `Cards`:  a thing, and two pages, each in its own file. */
function source(page?: string): ReactExportSource {
  const { scope, files } = parseSpellProject(
    [
      { path: "/Card.spell", contents: CARD },
      { path: "/Deck.spell", contents: DECK_PAGE },
      { path: "/Hand.spell", contents: HAND_PAGE }
    ],
    { projectPath: "@acme/cards" }
  )
  return {
    projectName: "Cards",
    files: files.map((file) => ({ path: file.path, part: file.match?.AST })),
    scope,
    page
  }
}

/** Export `page` (default the whole project), printing into `printed`, each check's command into `ran`. */
async function exported(
  { page, checks = true, failing }: { page?: string; checks?: boolean; failing?: string } = {},
  printed: string[] = [],
  ran: string[] = []
) {
  return exportToReact(
    source(page),
    { app, out, checks },
    {
      profile: PROFILE,
      print: (line) => printed.push(line),
      runCheck: async (command, args, cwd) => {
        ran.push(`${command} ${args.join(" ")} @ ${cwd}`)
        return command === failing ? 1 : 0
      }
    }
  )
}

const DECK = "features/cards/pages/Deck.tsx"

describe("exportToReact", () => {
  test("writes every file, formatted as the profile says, with each page's test, and keeps each as its base", async () => {
    const result = await exported({ checks: false })
    expect(result.code).toBe(0)
    expect(result.written.map((done) => `${done.action} ${done.path}`)).toEqual([
      "written features/cards/types.ts",
      `written ${DECK}`,
      "written features/cards/pages/Hand.tsx",
      "written features/cards/pages/Deck.verify.test.tsx",
      "written features/cards/pages/Hand.verify.test.tsx"
    ])
    const deck = readFileSync(join(src, DECK), "utf8")
    // the sample's style:  semicolons
    expect(deck).toContain(`const [search, setSearch] = useState("");`)
    expect(readFileSync(join(out, "bases", DECK), "utf8")).toBe(deck)
  })

  test("exporting again keeps a hand edit;  a clash is left as a conflict and fails;  a deleted file stays deleted", async () => {
    await exported({ checks: false })
    const deck = join(src, DECK)
    write(deck, `// a hand edit\n${readFileSync(deck, "utf8")}`)
    unlinkSync(join(src, "features/cards/pages/Hand.tsx"))
    const again = await exported({ checks: false })
    expect(again.code).toBe(0)
    expect(again.written.filter((done) => done.action !== "unchanged")).toEqual([
      { path: DECK, action: "merged" },
      { path: "features/cards/pages/Hand.tsx", action: "deleted" }
    ])
    expect(readFileSync(deck, "utf8")).toMatch(/^\/\/ a hand edit\n/)

    // the same line changed by hand, and by the export
    write(
      join(out, "bases", DECK),
      readFileSync(join(out, "bases", DECK), "utf8").replace('useState("")', 'useState("x")')
    )
    write(deck, readFileSync(deck, "utf8").replace('useState("")', 'useState("y")'))
    const printed: string[] = []
    const clashed = await exported({ checks: false }, printed)
    expect(clashed.code).toBe(1)
    expect(clashed.written.find((done) => done.path === DECK)?.action).toBe("clashed")
    expect(readFileSync(deck, "utf8")).toContain("<<<<<<<")
    expect(printed).toContain("1 file(s) clashed with hand edits:  resolve the conflict markers in each")
  })

  test("a clash keeps its base, and is reported on every export until it's settled by hand;  then it merges", async () => {
    await exported({ checks: false })
    const deck = join(src, DECK)
    const base = join(out, "bases", DECK)
    const generated = readFileSync(deck, "utf8")
    // the same line changed by hand, and (through its kept base) by the export
    const lastExport = generated.replace('useState("")', 'useState("x")')
    write(base, lastExport)
    write(deck, generated.replace('useState("")', 'useState("y")'))
    const clashed = await exported({ checks: false })
    expect(clashed.code).toBe(1)
    expect(clashed.written.find((done) => done.path === DECK)?.action).toBe("clashed")
    expect(readFileSync(base, "utf8")).toBe(lastExport)
    const conflict = readFileSync(deck, "utf8")
    expect(conflict).toContain("<<<<<<<")

    // the same export again:  the same clash, the file and its base as they were
    const printed: string[] = []
    const again = await exported({ checks: false }, printed)
    expect(again.code).toBe(1)
    expect(again.written.filter((done) => done.action !== "unchanged")).toEqual([{ path: DECK, action: "clashed" }])
    expect(printed).toContain("1 file(s) clashed with hand edits:  resolve the conflict markers in each")
    expect(readFileSync(deck, "utf8")).toBe(conflict)
    expect(readFileSync(base, "utf8")).toBe(lastExport)

    // settled in the app's file, the hand's side kept:  the next export merges, and its text is the base
    const settled = generated.replace('useState("")', 'useState("y")')
    write(deck, settled)
    const merged = await exported({ checks: false })
    expect(merged.code).toBe(0)
    expect(merged.written.filter((done) => done.action !== "unchanged")).toEqual([{ path: DECK, action: "merged" }])
    expect(readFileSync(deck, "utf8")).toBe(settled)
    expect(readFileSync(base, "utf8")).toBe(generated)
  })

  test("the export folder given (`out`) holds everything kept:  nothing goes to the default one, in the home folder", async () => {
    const home = join(folder, "home")
    const before = process.env.HOME
    process.env.HOME = home
    try {
      await exported({ checks: false })
      expect(existsSync(join(out, "bases", DECK))).toBe(true)
      expect(existsSync(join(out, "shell.patch"))).toBe(true)
      expect(existsSync(home)).toBe(false)
      // none given:  the default, one per checkout, under the home folder
      rmSync(join(src, "features"), { recursive: true })
      await exportToReact(source(), { app, checks: false }, { profile: PROFILE, print: () => {} })
      const [kept] = readdirSync(join(home, ".spell", "react-exports"))
      expect(kept).toMatch(/^app-[0-9a-f]{8}$/)
      expect(existsSync(join(home, ".spell", "react-exports", kept!, "bases", DECK))).toBe(true)
    } finally {
      if (before === undefined) delete process.env.HOME
      else process.env.HOME = before
    }
  })

  test("one page:  its own file and what it needs, never the project's other pages", async () => {
    const parts = partsFor(source("/Deck.spell"))
    expect(parts).toHaveLength(2)
    const result = await exported({ page: "/Deck.spell", checks: false })
    expect(result.written.map((done) => done.path)).not.toContain("features/cards/pages/Hand.tsx")
    expect(() => partsFor(source("/Nowhere.spell"))).toThrow("/Nowhere.spell isn't a file of Cards")
  })

  test("one page that draws the project's views by their tags:  their files come along, a `... page` layout's too", async () => {
    const { scope, files } = parseSpellProject(
      [
        {
          path: "/Layout.spell",
          contents: `a "desk page" is a view\n\tits "queue" is text\n\tto draw it\n\t\t<stack spacing="lg"><header>{its queue}</header><children/></stack>\n`
        },
        { path: "/Reports.spell", contents: `a "reports page" is a thing\n\tto draw it\n\t\t<text>Reports</text>\n` },
        {
          path: "/Panel.spell",
          contents: `a "queue panel" is a view\n\tto draw it\n\t\t<stack><children/></stack>\n`
        },
        {
          path: "/Triage.spell",
          contents: `a "triage page" is a thing
	to draw it
		<desk-page queue="Billing">
			<queue-panel><text>Waiting on a reply</text></queue-panel>
		</desk-page>
`
        }
      ],
      { projectPath: "@acme/desk" }
    )
    const desk: ReactExportSource = {
      projectName: "Desk",
      files: files.map((file) => ({ path: file.path, part: file.match?.AST })),
      scope,
      page: "/Triage.spell"
    }
    expect(partsFor(desk)).toEqual([files[0]!.match?.AST, files[2]!.match?.AST, files[3]!.match?.AST])
    const result = await exportToReact(desk, { app, out, checks: false }, { profile: PROFILE, print: () => {} })
    expect(result.written.map((done) => done.path)).toEqual([
      "features/desk/components/DeskPage.tsx",
      "features/desk/components/QueuePanel.tsx",
      "features/desk/pages/Triage.tsx",
      "features/desk/pages/Triage.verify.test.tsx"
    ])
  })

  test("files of a project it imports compiled:  read for their things, never a page's", () => {
    const { scope, files } = parseSpellProject(
      [
        { path: "/Reports.spell", contents: `a "reports page" is a thing\n\tto draw it\n\t\t<text>Reports</text>\n` },
        {
          path: "/@acme/help/Articles.spell",
          contents: `a "faq page" is a thing\n\tits "question" is text\n\tits "answer" is text\n`
        },
        {
          path: "/Triage.spell",
          contents: `a "triage page" is a thing\n\tits "faq" is a faq page\n\tto draw it\n\t\t<text>Triage</text>\n`
        }
      ],
      { projectPath: "@acme/desk" }
    )
    const desk: ReactExportSource = {
      projectName: "Desk",
      files: files.map((file, index) => ({
        path: file.path,
        part: file.match?.AST,
        ...(index === 1 && { imported: true })
      })),
      scope
    }
    const parts = files.map((file) => file.match?.AST)
    // one page naming a thing of the imported file's:  it comes along, though that thing is named `... page`
    expect(partsFor({ ...desk, page: "/Triage.spell" })).toEqual([parts[1], parts[2]])
    // the whole project:  every file, the imported one's too, for its things (the writer writes none of its types
    // nothing of the project's own needs)
    expect(partsFor(desk)).toEqual(parts)
  })

  test("prints the shell's edits as a patch, saved in the export folder, never written into the app", async () => {
    const printed: string[] = []
    const result = await exported({ page: "/Deck.spell", checks: false }, printed)
    expect(result.patch).toContain("--- a/acme-desk/src/app/routes.ts")
    expect(result.patch).toContain(`+  cards: {\n+    deck: "/cards/deck",\n+  },`)
    expect(result.patch).toContain(`+const Deck = lazy(() => import("@/features/cards/pages/Deck"));`)
    expect(result.patch).toContain("+  { path: ROUTES.cards.deck, element: page(<Deck />) },")
    expect(result.patch).toContain(`{ title: "Deck", icon: Ticket, path: ROUTES.cards.deck }`)
    expect(result.patch).toContain(`+  ["/cards/deck", "Cards > Deck"],`)
    expect(readFileSync(join(out, "shell.patch"), "utf8")).toBe(result.patch)
    expect(readFileSync(join(src, "app/routes.ts"), "utf8")).toBe(SHELL["app/routes.ts"])
    expect(printed.join("\n")).toContain(result.patch.trimEnd())
  })

  test("runs the profile's checks in the app's checkout, {files} the files written;  a failing one fails the export", async () => {
    const ran: string[] = []
    const result = await exported({ page: "/Deck.spell", failing: "eslint" }, [], ran)
    const checkout = join(app, "acme-desk")
    expect(ran).toEqual([
      `tsc --noEmit @ ${checkout}`,
      `eslint src/features/cards/types.ts src/${DECK} src/features/cards/pages/Deck.verify.test.tsx @ ${checkout}`,
      `vitest run src/features/cards/pages/Deck.verify.test.tsx @ ${checkout}`
    ])
    expect(result.checks).toEqual([
      { name: "typecheck", code: 0 },
      { name: "lint", code: 1 },
      { name: "test", code: 0 }
    ])
    expect(result.code).toBe(1)
  })

  test("stops before writing anything, naming what it can't write", async () => {
    const { scope, files } = parseSpellProject(
      [
        {
          path: "/Odd.spell",
          contents: `a "odd chip" is a view\n\tits "me" is it\n\tto draw it\n\t\t<text>Odd</text>\n\na "odd page" is a thing\n\tto draw it\n\t\t<odd-chip/>\n`
        }
      ],
      { projectPath: "@acme/odd" }
    )
    const odd = { projectName: "Odd", files: files.map((file) => ({ path: file.path, part: file.match?.AST })), scope }
    await expect(exportToReact(odd, { app, out }, { profile: PROFILE, print: () => {} })).rejects.toThrow(
      "The React export can't write these yet"
    )
  })
})

describe("loadProfile", () => {
  test("loads a profile file kept outside Spell, its defineOutputProfile() from the kit", async () => {
    const file = join(folder, "app.profile.ts")
    write(
      file,
      `import { defineOutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"
const width: number = 100
export default defineOutputProfile({ ...SAMPLE_OUTPUT_PROFILE, app: { ...SAMPLE_OUTPUT_PROFILE.app, src: "web" }, layout: { ...SAMPLE_OUTPUT_PROFILE.layout }, helpers: {}, icons: {}, views: {}, ui: {}, data: SAMPLE_OUTPUT_PROFILE.data, shell: SAMPLE_OUTPUT_PROFILE.shell })
export const style = { width }
`
    )
    const profile = await loadProfile(file)
    expect(profile.app.src).toBe("web")
    await expect(loadProfile(undefined)).rejects.toThrow("--output-profile <file>")
    await expect(loadProfile(join(folder, "none.ts"))).rejects.toThrow("no profile at")
  })
})

describe("reactVersionOf", () => {
  test("reads the app's React from its package.json:  19 from 19 on, else 18;  none named, undefined", () => {
    const versionFor = (manifest: object) => {
      write(join(folder, "package.json"), JSON.stringify(manifest))
      return reactVersionOf(folder)
    }
    expect(versionFor({ dependencies: { react: "^18.3.1" } })).toBe(18)
    expect(versionFor({ dependencies: { react: "~19.1.0" } })).toBe(19)
    expect(versionFor({ peerDependencies: { react: ">=20" } })).toBe(19)
    expect(versionFor({ dependencies: {} })).toBeUndefined()
  })
})

describe("endpointsInText", () => {
  test("reads each endpoint's method, path and hook off an RTK Query API file", () => {
    const api = `export const ticketsApi = deskApi.injectEndpoints({
  endpoints: (builder) => ({
    getTicket: builder.query<Ticket, number>({
      query: (id) => \`/tickets/\${id}\`,
    }),
    getTickets: builder.query<Ticket[], void>({
      query: () => ({ url: "/tickets", params: {} }),
    }),
    closeTicket: builder.mutation<void, number>({
      query: (id) => ({ url: \`/tickets/\${id}/close\`, method: "PUT" }),
    }),
  }),
});
`
    expect(endpointsInText(api, "@/features/tickets/api")).toEqual([
      { method: "GET", path: "/tickets/{id}", hook: "useGetTicketQuery", from: "@/features/tickets/api" },
      { method: "GET", path: "/tickets", hook: "useGetTicketsQuery", from: "@/features/tickets/api" },
      { method: "PUT", path: "/tickets/{id}/close", hook: "useCloseTicketMutation", from: "@/features/tickets/api" }
    ])
  })

  test("a parameter worked out in the path is read as one", () => {
    const api = `    getTicketHistory: builder.query<Change[], string>({
      query: (ticketId) => \`/tickets/\${encodeURIComponent(ticketId)}/history\`,
    }),
`
    expect(endpointsInText(api, "@/services/api")).toEqual([
      { method: "GET", path: "/tickets/{ticketId}/history", hook: "useGetTicketHistoryQuery", from: "@/services/api" }
    ])
  })
})

describe("ReactShellPatch", () => {
  const page = new ShellPage("Deck", "@/features/cards/pages/Deck", "Deck", { title: "Cards" })

  test("adds a page under its feature's key, the feature's made when it's missing, in the app's comma style", () => {
    const edits = new ReactShellPatch("ROUTES")
    const once = edits.routes(`export const ROUTES = {\n  home: "/"\n}\n`, page)
    expect(once).toBe(`export const ROUTES = {\n  home: "/",\n  cards: {\n    deck: "/cards/deck"\n  }\n}\n`)
    const hand = new ShellPage("Hand", "@/features/cards/pages/Hand", "Hand", { title: "Cards" })
    expect(edits.routes(once, hand)).toContain(`  cards: {\n    deck: "/cards/deck",\n    hand: "/cards/hand"\n  }`)
  })

  test("a file with no line of the kind to copy is left as it is, with a note", () => {
    const edits = new ReactShellPatch("ROUTES")
    expect(edits.breadcrumbs("export const breadcrumbs = []\n", page, "breadcrumb.ts")).toBe(
      "export const breadcrumbs = []\n"
    )
    expect(edits.notes).toEqual(["breadcrumb.ts:  no breadcrumb line to copy;  add Deck's by hand"])
  })

  test("a section of the profile's:  its key and address, a new menu section copied from the last, its icon imported", () => {
    const explore = new ShellPage("Deck", "@/features/cards/pages/Deck", "Deck", { title: "Explore", icon: "ListTodo" })
    const edits = new ReactShellPatch("ROUTES")
    expect(edits.routes(SHELL["app/routes.ts"], explore)).toContain(`  explore: {\n    deck: "/explore/deck",\n  },`)
    const nav = `import { Ticket, type LucideIcon } from "lucide-react";

export const navSections = [
  {
    title: "Work",
    items: [{ title: "Tickets", icon: Ticket, path: ROUTES.work.tickets }],
  },
];
`
    const once = edits.nav(nav, explore)
    expect(once).toBe(`import { ListTodo, Ticket, type LucideIcon } from "lucide-react";

export const navSections = [
  {
    title: "Work",
    items: [{ title: "Tickets", icon: Ticket, path: ROUTES.work.tickets }],
  },
  {
    title: "Explore",
    items: [{ title: "Deck", icon: ListTodo, path: ROUTES.explore.deck }],
  },
];
`)
    const hand = new ShellPage("Hand", "@/features/cards/pages/Hand", "Hand", { title: "Explore" })
    expect(edits.nav(once, hand)).toContain(
      `items: [{ title: "Deck", icon: ListTodo, path: ROUTES.explore.deck }, { title: "Hand", icon: ListTodo, path: ROUTES.explore.hand }],`
    )
    expect(edits.breadcrumbs(SHELL["components/Layout/breadcrumb.ts"], explore)).toContain(
      `["/explore/deck", "Explore > Deck"],`
    )
  })

  test("a menu item is an object with a title:  a button's handler going to a route is left alone", () => {
    const nav = `const sections = [
  {
    title: "Work",
    items: [{ title: "Tickets", icon: Ticket, path: ROUTES.work.tickets }],
  },
];
const Bar = () => <Button onClick={() => go(ROUTES.settings.root)}>Settings</Button>;
`
    const edited = new ReactShellPatch("ROUTES").nav(
      nav,
      new ShellPage("Deck", "@/features/cards/pages/Deck", "Deck", { title: "Work" })
    )
    expect(edited).toContain(
      `{ title: "Tickets", icon: Ticket, path: ROUTES.work.tickets }, { title: "Deck", icon: Ticket, path: ROUTES.work.deck }`
    )
    expect(edited).toContain(`onClick={() => go(ROUTES.settings.root)}>`)
  })

  test("a menu section titled by its label:  the page's item goes in it", () => {
    const nav = `const sections = [
  {
    label: "Work",
    items: [
      { title: "Tickets", icon: Ticket, path: ROUTES.work.tickets },
    ],
  },
  {
    label: "Admin",
    items: [{ title: "Users", icon: User, path: ROUTES.admin.users }],
  },
];
`
    const edited = new ReactShellPatch("ROUTES").nav(
      nav,
      new ShellPage("Deck", "@/features/cards/pages/Deck", "Deck", { title: "Work" })
    )
    expect(edited).toContain(
      `{ title: "Tickets", icon: Ticket, path: ROUTES.work.tickets }, { title: "Deck", icon: Ticket, path: ROUTES.work.deck },`
    )
  })

  test("a page taking values in its address:  its route in the routes object, its router line adding its values", () => {
    const ticket = new ShellPage(
      "Ticket",
      "@/features/cards/pages/Ticket",
      "Ticket",
      { title: "Work" },
      "/:picked/:part?"
    )
    const edits = new ReactShellPatch("ROUTES")
    expect(edits.routes(SHELL["app/routes.ts"], ticket)).toContain(`ticket: "/work/ticket"`)
    expect(edits.router(SHELL["app/Router.tsx"], ticket)).toContain(
      "  { path: `${ROUTES.work.ticket}/:picked/:part?`, element: page(<Ticket />) },"
    )
  })

  test("a router of <Route> elements:  the page's route copied from its last one-line <Route>", () => {
    const router = `const Tickets = lazy(() => import("@/features/work/pages/Tickets"));

export const AppRoutes = () => (
  <Routes>
    <Route
      path={ROUTES.work.root}
      element={<Tickets />}
    />
    <Route path={ROUTES.work.tickets} element={<Tickets />} />
  </Routes>
);
`
    const edited = new ReactShellPatch("ROUTES").router(router, page)
    expect(edited).toContain(`const Deck = lazy(() => import("@/features/cards/pages/Deck"));`)
    expect(edited).toContain(
      `    <Route path={ROUTES.work.tickets} element={<Tickets />} />\n    <Route path={ROUTES.cards.deck} element={<Deck />} />\n`
    )
  })

  test("a page the router already loads isn't added again", () => {
    const router = `const Deck = lazy(() => import("@/features/cards/pages/Deck"))\n`
    expect(new ReactShellPatch("ROUTES").router(router, page)).toBe(router)
  })
})
