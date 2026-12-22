import { describe, expect, test } from "vite-plus/test"

import type { OutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { ReactWriter, type ReactExport } from "spell/parser/parser/writers/ReactWriter"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"
import { parseSpellProject } from "spell/parser/spell/test"

/**
 * `ReactWriter` on a help desk whose places the profile maps to another site's whole address (`https://...`), not a
 * path on the app's server:  read by the browser itself, through a `fetchBaseQuery()` of its own, so the app's
 * headers (its sign-in) never go there.
 */

/** `contents`, one file, exported into the feature folder `cards`, the desk's paths at `paths`. */
function exported(contents: string, paths: Record<string, string | { at: string; listsIn?: string | false }>): ReactExport {
  const profile: OutputProfile = {
    ...SAMPLE_OUTPUT_PROFILE,
    data: { ...SAMPLE_OUTPUT_PROFILE.data, idType: "string", places: { "@acme/shop#desk": { paths } } }
  }
  const { scope, files } = parseSpellProject([{ path: "/Desk.spell", contents }], { projectPath: "@acme/shop" })
  return ReactWriter.exportProject({ parts: files.map((file) => file.match?.AST), scope, profile, feature: "cards" })
}

const DESK = `desk is a web server at "https://desk.example.com"
	the desk status lives at "/status"

a "desk status" is a thing
	it lives in desk
	its "open" is a number

a "ticket" is a thing
	it is loaded from "/tickets"
	its "number" is text
	its "subject" is text
	its id is its "number"

Desk Screen is a page
	its "number" is text
	to draw it
		<stack>
			<for status in every desk status><text>{status's open}</text></for>
			<for ticket in every ticket><text>{ticket's subject}</text></for>
		</stack>
`

describe("ReactWriter:  a place at another site's address", () => {
  const STATUS = "https://status.example.com/api/status"
  const TICKETS = "https://status.example.com/api/tickets"

  test("read by the browser itself:  a fetchBaseQuery() of its own, none of the app's headers", () => {
    const { files, cantWrite } = exported(DESK, { "/status": STATUS, "/tickets": { at: TICKETS, listsIn: false } })
    expect(cantWrite).toEqual([])
    const api = files.get("features/cards/api.ts")!
    expect(api).toMatch(/^import \{ fetchBaseQuery \} from "@reduxjs\/toolkit\/query\/react"\n/)
    expect(api).toContain("const elsewhere = fetchBaseQuery()")
    expect(api).toContain(`getTickets: builder.query<Ticket[], void>({
      queryFn: async (_params, api, extra) => {
        const answer = await elsewhere("${TICKETS}", api, extra)
        return answer.error ? { error: answer.error } : { data: answer.data as Ticket[] }
      },`)
    expect(api).not.toContain("query: ()")
  })

  test("one thing at its address:  a list of one;  a list wrapped:  off its key", () => {
    const api = exported(DESK, { "/status": STATUS, "/tickets": { at: TICKETS, listsIn: "rows" } }).files.get(
      "features/cards/api.ts"
    )!
    expect(api).toContain("{ data: [answer.data as DeskStatus] }")
    expect(api).toContain("{ data: (answer.data as { rows: Ticket[] }).rows }")
  })

  test("only the reads at another site's address:  the rest through the app's API, as ever", () => {
    const api = exported(DESK, { "/status": STATUS, "/tickets": "/desk/tickets" }).files.get("features/cards/api.ts")!
    expect(api).toContain('query: () => "/desk/tickets"')
    expect(api.match(/elsewhere\(/g)).toHaveLength(1)
  })

  test("a thing read by its id there:  not written yet, so it stops the export", () => {
    const { cantWrite } = exported(
      DESK.replace(
        "Desk Screen is a page\n\tits \"number\" is text",
        "Desk Screen is a page\n\tits \"number\" is text\n\tits \"ticket\" is the ticket whose id is its number"
      ).replace("</stack>", "\t<text>{its ticket's subject}</text>\n\t\t</stack>"),
      { "/status": STATUS, "/tickets": { at: TICKETS, listsIn: false } }
    )
    expect(cantWrite.map((it) => it.what)).toContain("the place '@acme/shop#desk'")
  })
})
