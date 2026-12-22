import { describe, expect, test } from "vite-plus/test"

import type { OutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { ReactWriter, type ReactExport } from "spell/parser/parser/writers/ReactWriter"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"
import { parseSpellProject } from "spell/parser/spell/test"

/**
 * `ReactWriter` on a help desk's table whose columns the person picks (`OutputProfile`'s table `picks`):  the app's
 * table takes every column and does the picking, the design's own Columns menu left out.
 */

const TABLE = SAMPLE_OUTPUT_PROFILE.ui.table as Extract<OutputProfile["ui"][string], { component: string }>

/** The sample profile, its table picking its own columns, and the design's Columns menu left out. */
const PICKS: OutputProfile = {
  ...SAMPLE_OUTPUT_PROFILE,
  ui: {
    ...SAMPLE_OUTPUT_PROFILE.ui,
    table: {
      ...TABLE,
      props: { "resizable-columns": "resizableColumns" },
      table: {
        ...TABLE.table!,
        shown: "defaultVisibleColumnIds",
        picks: {
          use: "the shown columns of ... in ...",
          keptIn: "tablePreferenceKey",
          column: { id: "property", header: "title", hidden: "hidden" },
          keeps: ["ui-column-resized"]
        }
      }
    }
  },
  leftOut: { "column chooser": "the app's table draws its own Columns menu" },
  data: { ...SAMPLE_OUTPUT_PROFILE.data, idType: "string", places: { "@acme/shop#desk": { base: "/desk" } } }
}

/** `contents`, one file, exported into the feature folder `cards`. */
function exported(contents: string, profile: OutputProfile = PICKS): ReactExport {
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
	its id is its "number"

my table columns is stored on this device

a "table choice" is a thing
	it lives in my table columns
	its "table" is text
	its "shown" is a list of text

a "column width" is a thing
	it lives in my table columns
	its "table" is text
	its "property" is text
	its "width" is text

a "table column" is a thing
	its "property" is text
	its "title" is text
	its "hidden" is yes or no
	its "width" is text

to the ticket columns
	return a new list of table columns:
		- property = "subject", title = "Subject"
		- property = "queue", title = "Queue", width = "8em"
		- property = "number", title = "Number", width = "6em", hidden

to the shown columns of (columns as a list) in (wanted as text)
	set found to a new list of table columns
	set kept to the first table choice where its table is wanted
	for column in columns
		if kept is not nothing and kept's shown includes column's property
			add column to found
		otherwise if column's hidden is no
			add column to found
	return found

to the kept widths in (wanted as text)
	return every column width where its table is wanted

to the width for (column as a table column) among (widths as a list)
	set kept to the first item of (columnwidths in widths where its property is column's property)
	if kept is nothing
		return column's width
	return kept's width

to keep width (width as a number) for column (index as a number) among (columns as a list) in (wanted as text)
	set column to item (index + 1) of columns
	set kept to a new column width with table = wanted, property = column's property, width = "" + width + "px"
	add kept to the column widths

a "column chooser" is a view
	its "table" is text
	its "from" is a list of table columns
	to draw it
		<button icon="columns">Columns</button>
`

const BOARD = `${DESK}
Ticket Board is a page
	its "table name" is "tickets"
	its "shown" is the shown columns of (the ticket columns) in (its table name)
	its "drawn" is [its shown]
	its "widths" is the kept widths in its table name
	to draw it
		<stack>
			<column-chooser table={its table name} from={the ticket columns} />
			<for picked in its drawn>
				<for ticket in every ticket as="table" resizable-columns on-ui-column-resized={keep width event's detail's width for column event's detail's column among picked in the table name}>
					<for column in picked>
						<cell {its title} width={the width for column among the widths}>
							<if column is the first item of picked><text font="bold">{ticket's subject}</text></if>
							<otherwise if its property is "queue"><text>{ticket's queue}</text></otherwise>
							<otherwise><text>{ticket's number}</text></otherwise>
						</cell>
					</for>
				</for>
			</for>
		</stack>
`

/** The page's file, and what couldn't be written. */
function board(contents = BOARD, profile: OutputProfile = PICKS): { page: string; cantWrite: ReactExport["cantWrite"]; warnings: readonly string[] } {
  const { files, cantWrite, warnings } = exported(contents, profile)
  return { page: files.get("features/cards/pages/TicketBoard.tsx") ?? "", cantWrite, warnings }
}

describe("ReactWriter:  a table whose columns the person picks", () => {
  test("the app's table takes every column, picks them itself, keeps them by the table's name", () => {
    const { page, cantWrite } = board()
    expect(cantWrite).toEqual([])
    expect(page).toContain("tablePreferenceKey={tableName}")
    expect(page).toContain(
      "columns={shown.map((column) => ({ id: column.property, header: column.title, cell: (ticket: Ticket) =>"
    )
    expect(page).toContain(
      "defaultVisibleColumnIds={shown.filter((column) => !column.hidden).map((column) => column.property)}"
    )
  })

  test("the design's pick is written as every column, waiting for nothing", () => {
    const { page } = board()
    expect(page).toContain("const shown = theTicketColumns()")
    expect(page).not.toContain("await")
    expect(page).not.toMatch(/theShownColumns/)
  })

  test("each column's cell as the design draws it, the loop's column its own", () => {
    expect(board().page).toContain(`cell: (ticket: Ticket) => column === shown[0] ? (
          <span className="font-semibold">{ticket.subject}</span>
        ) : column.property === "queue" ? (`)
  })

  test("a <for> over a list of one made here:  what it draws, once, its item named by what it is", () => {
    const { page } = board()
    expect(page).not.toContain("drawn")
    expect(page).not.toContain(".map((picked")
  })

  test("a <for> over a list of one made here, drawn while it waits:  still drawn once, its table the app's", () => {
    const waits = BOARD.replace(
      "\t\t\t<for picked in its drawn>\n",
      "\t\t\t<for picked in its drawn>\n\t\t\t\t<loading>\n\t\t\t\t\t<text>…</text>\n\t\t\t\t</loading>\n"
    )
    expect(waits).toContain("<loading>")
    const { page, cantWrite } = board(waits)
    expect(cantWrite).toEqual([])
    expect(page).not.toContain(".map((picked")
    expect(page).toContain("tablePreferenceKey={tableName}")
  })

  test("the table's own attributes the profile maps:  a bare one a bare prop", () => {
    expect(board().page).toMatch(/\n\s+resizableColumns\n/)
  })

  test("its widths kept by the app's table:  the design's handler left out and said, what only it and the cells read not written", () => {
    const { page, cantWrite, warnings } = board()
    expect(warnings).toContain("<table on-ui-column-resized>, in page 'TicketBoard':  left out, as the app's table handles it itself")
    // the kept widths read a place the profile doesn't map:  nothing written reads them, so nothing refuses
    expect(cantWrite).toEqual([])
    expect(page).not.toMatch(/widths|theKeptWidthsIn|keepWidth|theWidthFor/i)
  })

  test("the design's Columns menu, left out by the profile:  not written, and said", () => {
    const { page, warnings } = board()
    expect(page).not.toContain("ColumnChooser")
    expect(warnings).toContain("<column-chooser>, in page 'TicketBoard', is left out:  the app's table draws its own Columns menu")
  })

  test("with the app's type of a column:  the columns a memo, after what they're picked from", () => {
    const typed: OutputProfile = {
      ...PICKS,
      ui: {
        ...PICKS.ui,
        table: {
          ...(PICKS.ui.table as typeof TABLE),
          table: { ...(PICKS.ui.table as typeof TABLE).table!, columnsType: { type: "ColumnDef", from: "@/shared/components" } }
        }
      }
    }
    const { page, cantWrite } = board(BOARD, typed)
    expect(cantWrite).toEqual([])
    expect(page).toContain(
      "const ticketColumns = useMemo<ColumnDef<Ticket>[]>(() => shown.map((column) => ({ id: column.property, header: column.title, cell: (ticket) =>"
    )
    expect(page).toMatch(/\}\)\), \[shown\]\)/)
    expect(page).toContain("columns={ticketColumns}")
  })

  test("a loop it can't follow to the design's pick:  refused, naming the pick", () => {
    const { cantWrite } = board(BOARD.replace('its "drawn" is [its shown]', 'its "drawn" is [the ticket columns]'))
    expect(cantWrite.map((it) => it.why)).toContain(
      "its columns are known only as it runs, and they aren't the columns 'the shown columns of ... in ...' picks (`table.picks`)"
    )
  })

  test("without picks in the profile:  refused, as the table takes its columns as written", () => {
    const { cantWrite } = board(BOARD, { ...PICKS, ui: SAMPLE_OUTPUT_PROFILE.ui })
    expect(cantWrite.map((it) => it.what)).toContain("a table's cells drawn in a loop")
  })
})

describe("ReactWriter:  a new list made with its items", () => {
  test("those items, in order, each a whole thing", () => {
    expect(board().page).toContain(
      `return [{ property: "subject", title: "Subject", hidden: false, width: "" }, { property: "queue", title: "Queue", hidden: false, width: "8em" }, { property: "number", title: "Number", hidden: true, width: "6em" }]`
    )
  })
})

