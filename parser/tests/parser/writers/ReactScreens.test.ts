import { describe, expect, test } from "vite-plus/test"

import type { OutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { ReactWriter, type ReactExport } from "spell/parser/parser/writers/ReactWriter"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"
import { parseSpellProject } from "spell/parser/spell/test"

/**
 * `ReactWriter` on what a big screen of a help desk draws:  things made on the page with ids of their own, lists
 * sorted here, a word of a few, views built on others, an element's own events.
 */

/** The sample profile, for an app that ships no Spell UI. */
const NO_SPELL_UI: OutputProfile = {
  ...SAMPLE_OUTPUT_PROFILE,
  spellUi: false,
  ui: {
    ...Object.fromEntries(Object.entries(SAMPLE_OUTPUT_PROFILE.ui).filter(([, map]) => "component" in map)),
    "desk-board": {
      component: "DeskBoard",
      from: "@/desk/DeskBoard",
      props: { queue: "queue" },
      events: { "desk-board-pick": { prop: "onPick", parameter: "detail" } }
    },
    "card[link=]": { component: "Link", from: "react-router-dom", props: { link: "to" }, holds: ["rest"] }
  },
  data: { ...SAMPLE_OUTPUT_PROFILE.data, idType: "string", places: { "@acme/shop#desk": { base: "/desk" } } }
}

/** `contents`, one file, exported into the feature folder `cards`. */
function exported(contents: string, profile: OutputProfile = NO_SPELL_UI): ReactExport {
  const { scope, files } = parseSpellProject([{ path: "/Desk.spell", contents }], { projectPath: "@acme/shop" })
  return ReactWriter.exportProject({
    parts: files.map((file) => file.match?.AST),
    scope,
    profile,
    feature: "cards"
  })
}

const DESK = `desk is a web server at "https://desk.example.com"

a "ticket" is a thing
	it is loaded from "/tickets"
	its "number" is text
	its "subject" is text
	its "queue" is text
	its "state" is one of open, waiting or closed
	its id is its "number"

a "queue line" is a thing
	its "kind" is text
	its "id" is text
	its "words" is text
`

const QUEUE_SCREEN = `${DESK}
Queue Screen is a page
	its "tickets" is Tickets in (every ticket) where its queue is not "closed", sorted by its subject or its number, sorted here
	its "lines" is
		set found to a new list of queue lines
		for ticket in its tickets
			add (a new queue line with kind = "ticket", id = ticket's number, words = ticket's subject) to found
		return found
	its "picked" is text
	to pick (chosen as text)
		set line to the first item of (QueueLines in its lines where its words is chosen)
		if line is nothing
			return
		set its picked to line's id
	to draw it
		<stack>
			<for line in its lines>
				<button onClick={pick line's words}>{line's words}</button>
			</for>
		</stack>
`

const BOARD_SCREEN = `${DESK}
Board Screen is a page
	its "picked" is text
	to pick (number as text)
		set its picked to number
	to draw it
		<stack>
			<desk-board queue="open" onDesk-board-pick={pick the event's detail's number} />
			<card link={"/tickets/" + its picked}>
				<text>{its picked}</text>
			</card>
		</stack>
`

const STATE_SCREEN = `${DESK}
a "toned view" is a view
	its "state" is text
	its "tone" is
		return the tone of its state
	its "words" is
		return its state as upper case
	its "hue" is
		return the hue of its state

to the tone of (state as text)
	if state is "open"
		return "good"
	return "plain"

to the hue of (state as text)
	if the tone of state is "good"
		return "green"
	return "grey"

a "state pill" is a toned view
	its "says" is text
	its "quiet" is yes or no
	its "wide" is text
	to draw it
		<stack style={"color: " + its hue + "; width: " + its wide}>
			<if its quiet>
				<text>{its says or its words}</text>
			</if>
			<otherwise if its says is not "">
				<text font="bold">{its says}</text>
			</otherwise>
			<otherwise>
				<text>{its words}</text>
			</otherwise>
		</stack>

State Screen is a page
	to draw it
		<stack>
			<for ticket in every ticket>
				<state-pill state={ticket's state} />
				<state-pill state={ticket's state} says="Loading" quiet />
			</for>
		</stack>
`

describe("ReactWriter:  a screen's own things, lists and views", () => {
  test("a thing made on the page keeps the id it says it has;  a list of them is keyed by place", () => {
    const { files, cantWrite } = exported(QUEUE_SCREEN)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/types.ts")).toContain(`export type QueueLine = {
  kind: string
  id: string
  words: string
}`)
    const page = files.get("features/cards/pages/QueueScreen.tsx")!
    expect(page).toContain(`found.push({ kind: "ticket", id: ticket.number, words: ticket.subject })`)
    expect(page).toContain(`{lines.map((line, index) => <Button key={index}`)
  })

  test("a list filtered and sorted here waits for nothing:  its useMemo has no await", () => {
    const page = exported(QUEUE_SCREEN).files.get("features/cards/pages/QueueScreen.tsx")!
    const tickets = page.split("\n").find((line) => line.includes("const tickets = useMemo("))!
    expect(tickets).toContain('.filter((Ticket: Ticket) => Ticket.queue !== "closed")')
    expect(tickets).not.toContain("await")
  })

  test("one of a few words:  a union of them", () => {
    expect(exported(QUEUE_SCREEN).files.get("features/cards/types.ts")).toContain(
      `  state: "open" | "waiting" | "closed"\n}`
    )
  })

  test("an element's own event the profile names:  its prop, handed the event's detail", () => {
    const { files, cantWrite } = exported(BOARD_SCREEN)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/pages/BoardScreen.tsx")).toContain(
      `<DeskBoard queue="open" onPick={(detail) => handlePickNumber(detail?.number)} />`
    )
  })

  test("an attribute naming the profile's entry, that the entry maps to a prop too:  written", () => {
    expect(exported(BOARD_SCREEN).files.get("features/cards/pages/BoardScreen.tsx")).toContain(
      "<Link to={`/tickets/${picked}`}>"
    )
  })

  test("a view built on another:  what only a left-out style reads, or nothing reads, isn't written", () => {
    const { files, cantWrite } = exported(STATE_SCREEN)
    expect(cantWrite).toEqual([])
    const pill = files.get("features/cards/components/StatePill.tsx")!
    // its hue fed only its style, its tone only its hue;  its width only its style, and no drawing gives it
    expect(pill).not.toMatch(/\b(?:tone|hue|wide)\b/)
    expect(pill).not.toContain("function theToneOf")
    expect(pill).not.toContain("function theHueOf")
    expect(pill).toContain(
      `export function StatePill({ state, says = "", quiet }: { state: string; says?: string; quiet?: boolean }) {
  const words = state.toLocaleUpperCase()`
    )
  })

  test("text read off what may be nothing, given a view:  the empty text then", () => {
    const { files, cantWrite } = exported(`${STATE_SCREEN}
First Screen is a page
	its "first" is the first item of every ticket
	to draw it
		<state-pill state={its first's state} />
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/pages/FirstScreen.tsx")).toMatch(/<StatePill state=\{\w+\?\.state \?\? ""\} \/>/)
  })

  test("a read filtered here by a value worked out:  after that value, and worked out again when it changes", () => {
    const { files, cantWrite } = exported(`${DESK}
a "line card" is a view
	its "line" is a queue line
	its "wanted" is
		return its line's words
	its "ticket" is the first ticket where its subject is the wanted
	to draw it
		<text>{its ticket's number}</text>

Line Screen is a page
	to draw it
		<line-card line={a new queue line with kind = "a", id = "1", words = "b"} />
`)
    expect(cantWrite).toEqual([])
    const card = files.get("features/cards/components/LineCard.tsx")!
    const wanted = card.indexOf("const wanted =")
    const filtered = card.indexOf("?.filter(")
    expect(wanted).toBeGreaterThan(-1)
    expect(filtered).toBeGreaterThan(wanted)
    expect(card).toContain(
      "const tickets = useMemo(() => allTickets?.filter((ticket: Ticket) => ticket.subject === wanted), [allTickets, wanted])"
    )
  })

  test("an <if> with an <otherwise if> and an <otherwise>:  one ternary, in order", () => {
    expect(exported(STATE_SCREEN).files.get("features/cards/components/StatePill.tsx")).toContain(`      {quiet ? (
        <p>{says || words}</p>
      ) : says !== "" ? (
        <p className="font-semibold">{says}</p>
      ) : (
        <p>{words}</p>
      )}`)
  })
})
