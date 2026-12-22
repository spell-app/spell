import { describe, expect, test } from "vite-plus/test";

import type { ReactEndpoint } from "spell/parser/parser/writers/ReactData";
import type { OutputProfile } from "spell/parser/parser/writers/OutputProfile";
import { ReactWriter } from "spell/parser/parser/writers/ReactWriter";
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile";
import { endpointsInText } from "spell/parser/cli/reactExport";
import { parseSpellProject } from "spell/parser/spell/test";

/**
 * `ReactWriter`, for a page an app already has the parts of:  a help desk's ticket page, its parts the app's own
 * components (`views`), its data the app's own hooks (`endpoints`) and functions (`helpers`).
 */

const DESK = `desk is a web server at "https://desk.example.com"
	it writes names like "opened_at"
	its next page is asked for with "limit" and "offset"

an "agent" is a thing
	it is loaded from "/agents"
	its "name" is text

a "ticket" is a thing
	it is loaded from "/tickets"
	it filters by assignee-id
	its "number" is text
	its "subject" is text
	its "assignee id" is text
	its "state" as one of open or closed
	its "urgent" is yes or no
	its "opened at" is a date
	its "note" is a ticket note, loaded from "/tickets/{id}/note"
	its id is its "number"

a "ticket note" is a thing
	it is loaded from "/tickets/{id}/note"
	its "body" is text
	its "word count" is a number
	its id is its "ticket_number"
`;

/** The app's parts, as views of the same names:  the app's components draw them. */
const PARTS = `a "screen header" is a view
	its "title" is text
	to draw it
		<header>{its title}</header>
		<children name="badges" />

a "state badge" is a view
	its "label" is text
	to draw it
		<text>{its label}</text>

a "fact sheet" is a view
	its "title" is text
	to draw it
		<stack><children /></stack>

a "fact line" is a view
	its "label" is text
	to draw it
		<text>{its label}</text>

a "note card" is a view
	its "body" is text
	its "words" is a number
	to draw it
		<text>{its body}</text>
`;

const PAGE = `to the shown name of (thing) in (kind as text)
	return thing's subject or thing's number

to the word count of (words as a number)
	if words is nothing
		return "-"
	return words + " words"

Ticket Screen is a page
	its "number" is text
	its "ticket" is a ticket, loaded by number
	its "note" is its ticket's note
	its "agent id" is text
	its "agent" is an agent, loaded by agent id
	its "title" is
		return the shown name of its ticket in "tickets"
	its "others" is the first 20 tickets where its assignee id is the page's number
	to draw it
		<stack>
			<screen-header title={its title}>
				<state-badge in="badges" label={its ticket's state as upper case} />
				<if its ticket's urgent>
					<state-badge in="badges" label="Urgent" />
				</if>
			</screen-header>
			<fact-sheet title="Ticket">
				<fact-line label="Number">{its ticket's number}</fact-line>
				<for other in its others>
					<fact-line label={other's subject}>{the word count of 3}</fact-line>
				</for>
			</fact-sheet>
			<note-card body={its note's body} words={its note's word count} />
			<text>{its agent's name}</text>
			<failed><text>{the error}</text></failed>
		</stack>

desk app is a site
	it has a Ticket Screen at "/tickets/:number", named "Ticket"
`;

const PROFILE: OutputProfile = {
  ...SAMPLE_OUTPUT_PROFILE,
  data: {
    ...SAMPLE_OUTPUT_PROFILE.data,
    idType: "string",
    places: { "@acme/shop#desk": { base: "/desk", listsIn: "results" } },
    types: { TicketNote: { name: "Note", from: "@/models/notes" } },
  },
  views: {
    "screen header": {
      component: "ScreenHeader",
      from: "@/shared/header",
      props: { title: "title" },
      slots: { badges: "badges" },
    },
    "state badge": {
      component: "Badge",
      from: "@/shared/badge",
      props: { label: "label" },
    },
    "fact sheet": {
      component: "FactSheet",
      from: "@/shared/facts",
      props: { title: "title" },
      listProps: {
        "fact line": { prop: "facts", props: { children: "value" } },
      },
    },
    "note card": {
      component: "NoteCard",
      from: "@/shared/notes",
      props: { body: "note.text", words: "note.count" },
    },
  },
  shell: { ...SAMPLE_OUTPUT_PROFILE.shell, section: { title: "Desk" } },
  routing: {
    adapter: "react-router",
    link: { component: "Link", name: "ScopedLink", from: "@/shared/links" },
  },
  helpers: {
    ...SAMPLE_OUTPUT_PROFILE.helpers,
    "the shown name of ... in ...": { use: "labelOf", from: "@/shared/labels" },
  },
};

/** The ticket page, exported with `PROFILE`:  its file, and what's said;  `endpoints`, the app's own. */
function ticketPage(endpoints?: ReactEndpoint[]) {
  const { scope, files } = parseSpellProject(
    [{ path: "/Desk.spell", contents: `${DESK}\n${PARTS}\n${PAGE}` }],
    {
      projectPath: "@acme/shop",
    },
  );
  const result = ReactWriter.exportProject({
    parts: files.map((file) => file.match?.AST),
    scope,
    profile: PROFILE,
    feature: "desk",
    elements: undefined,
    ...(endpoints && { endpoints }),
  });
  return {
    ...result,
    page: result.files.get("features/desk/pages/TicketScreen.tsx") ?? "",
  };
}

describe("ReactWriter, a page drawn with the app's own parts", () => {
  test("a view the profile names (`views`):  the app's component, its slots filled through an `<if>`", () => {
    const { page, cantWrite } = ticketPage();
    expect(cantWrite).toEqual([]);
    expect(page).toContain(`import { ScreenHeader } from "@/shared/header"`);
    expect(page).toContain(`        <ScreenHeader
          title={title}
          badges={<>
            <Badge label={ticket?.state.toLocaleUpperCase()} />
            {ticket?.urgent && <Badge label="Urgent" />}
          </>}
        />`);
  });

  test("children as a list prop (`listProps`), a `<for>` of them each thing's;  attributes as an object prop (`a.b`)", () => {
    const { page } = ticketPage();
    expect(page).toContain(
      `facts={[{ label: "Number", value: ticket?.number }, ...(others ?? []).map((other) => ({ label: other.subject, value: theWordCountOfWords(3) }))]}`,
    );
    expect(page).toContain(
      `<NoteCard note={{ text: note?.body, count: note?.word_count }} />`,
    );
  });

  test("one page alone:  the views the app draws, and those it takes as data, aren't written", () => {
    const { scope, files } = parseSpellProject(
      [
        { path: "/Desk.spell", contents: `${DESK}\n${PARTS}` },
        { path: "/Ticket.spell", contents: PAGE },
      ],
      { projectPath: "@acme/shop" },
    );
    const known = files.map((file) => file.match?.AST);
    const one = ReactWriter.exportProject({
      scope,
      profile: PROFILE,
      feature: "desk",
      elements: undefined,
      parts: known,
      known,
      imported: [known[0]],
    });
    expect(one.cantWrite).toEqual([]);
    expect([...one.files.keys()]).toEqual([
      "features/desk/types.ts",
      "features/desk/pages/TicketScreen.tsx",
      "features/desk/api.ts",
    ]);
  });

  test("the project's functions:  the app's own by their words (`helpers`), else written after the component", () => {
    const { page } = ticketPage();
    expect(page).toContain(`import { labelOf } from "@/shared/labels"`);
    expect(page).toContain(`const title = labelOf(ticket!, "tickets")`);
    expect(page).toContain(`function theWordCountOfWords(words: number) {
  if (words === undefined) return "-"
  return \`\${words} words\`
}`);
  });

  test("reads:  a where and a size handed to the server;  a read thing's own (`its ticket's note`), by the page's id", () => {
    const { page } = ticketPage();
    expect(page).toContain(
      `const { data: others, error: othersError } = useGetTicketsQuery({ assignee_id: number, limit: 20 })`,
    );
    expect(page).toContain(
      `const { data: note } = useGetTicketNoteQuery(number)`,
    );
    // the address's value nothing sets:  no setter, and the routes it'd use not imported
    expect(page).toContain(
      `const { number = "" } = useParams<{ number: string }>()`,
    );
    expect(page).not.toContain("ROUTES");
  });

  test("a `<failed>` round several reads:  any one failing, the first's error said", () => {
    const { page } = ticketPage();
    expect(page).toContain(`    ticketError || othersError || agentError ? (
      <p>{errorMessage(ticketError ?? othersError ?? agentError)}</p>
    ) : (`);
  });

  test("one of the app's own hooks:  handed its values under its own names (`params`), its list read off its answer", () => {
    const { page } = ticketPage([
      {
        method: "GET",
        path: "/desk/tickets",
        hook: "useTicketRowsQuery",
        from: "@/services/api",
        params: { assignee_id: "assigneeId" },
      },
    ]);
    expect(page).toContain(
      `const { data: othersPage, error: othersError } = useTicketRowsQuery({ assigneeId: number, limit: 20 })`,
    );
    expect(page).toContain(`const others = othersPage?.results`);
  });

  test("an app's endpoint, read:  each value it sends under the server's name, by the name it's handed", () => {
    const text = `  getRows: builder.query<Page, { ownerId: string; limit?: number }>({
      query: ({ ownerId, limit = 1 }) => ({
        url: '/rows',
        params: { kind: 'row', owner_id: ownerId, limit },
      }),
    }),`;
    expect(endpointsInText(text, "@/services/api")).toEqual([
      {
        method: "GET",
        path: "/rows",
        hook: "useGetRowsQuery",
        from: "@/services/api",
        params: { owner_id: "ownerId" },
      },
    ]);
  });
});
