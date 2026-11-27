import { describe, expect, test } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/**
 * A long `a new X with ...` line compiles at once (epic `language` P69, T170):
 * each field it set, each `a or b`, used to multiply the work by 2 to 10.
 * - The parse memo (`P.ParseMemo`) remembers what each rule matched at each place while a line is parsed.
 * - Eight fields take about a second on their own;  before, THREE took nearly four minutes.
 *   The bound is five seconds, as the whole suite running at once slowed them past two.
 */

/** Longest a line may take:  generous, so a busy machine never fails it. */
const MOST_MS = 5000

const TYPES = [
  'a "job" is a thing',
  '  its "code" is text',
  '  its "title" is text',
  '  its "label" is text',
  '  its "owner" is text',
  '  its "state" is text',
  '  its "start time" is a date',
  '  its "sent time" is a date',
  '  its "made time" is a date',
  'a "run" is a thing',
  '  its "name" is text',
  '  its "source" is text',
  '  its "owner" is text',
  '  its "status" is text',
  '  its "started" is a date',
  '  its "kind" is text',
  '  its "note" is text',
  '  its "extra" is text',
  '  its "job" is a job'
]

/** `fields`, set on a new run in an action, compiled:  its javascript's `new Run(...)` line, its errors, and how long. */
function compiled(fields: string[]) {
  const lines = [
    ...TYPES,
    "to list the runs",
    "  set found to a new list of runs",
    "  for job in every job",
    `    set row to a new run with ${fields.join(", ")}`,
    "  return found"
  ]
  const started = performance.now()
  const [file] = parseSpellProject([{ path: "/Test.spell", contents: lines.join("\n") }]).files
  const ms = performance.now() - started
  const js = `${file!.compiled}`
  return { js: js.slice(js.indexOf("const row")), errors: file!.errors.map((error) => `${error}`), ms }
}

describe("a long `a new X with ...` line", () => {
  test("eight fields, each `a or b or c`, compile in about a second, to one `new Run(...)`", () => {
    const { js, errors, ms } = compiled([
      "name = job's title or job's label or job's code",
      "source = job's code or job's label or job's title",
      "owner = job's owner or job's label or job's code",
      "status = job's state or job's label or job's code",
      "started = job's start time or job's sent time or job's made time",
      "kind = job's label or job's code or job's title",
      "note = job's title or job's code or job's label",
      "extra = job's owner or job's state or job's code"
    ])
    expect(errors).toEqual([])
    expect(ms).toBeLessThan(MOST_MS)
    expect(js).toContain(
      [
        "const row = new Run({",
        "        name: job.title || job.label || job.code,",
        "        source: job.code || job.label || job.title,",
        "        owner: job.owner || job.label || job.code,",
        "        status: job.state || job.label || job.code,",
        "        started: job.startTime || job.sentTime || job.madeTime,",
        "        kind: job.label || job.code || job.title,",
        "        note: job.title || job.code || job.label,",
        "        extra: job.owner || job.state || job.code",
        "      })"
      ].join("\n")
    )
  })

  test("the write-up's line, seven fields of every kind, compiles to the same `new Run(...)` as one field a line would", () => {
    const { js, errors, ms } = compiled([
      "name = job's title or job's label",
      'source = "Local"',
      "owner = job's owner",
      "status = job's state",
      "started = job's start time or job's sent time",
      "job = job",
      "kind = job's label or job's code"
    ])
    expect(errors).toEqual([])
    expect(ms).toBeLessThan(MOST_MS)
    expect(js).toContain(
      [
        "const row = new Run({",
        "        name: job.title || job.label,",
        '        source: "Local",',
        "        owner: job.owner,",
        "        status: job.state,",
        "        started: job.startTime || job.sentTime,",
        "        job: job,",
        "        kind: job.label || job.code",
        "      })"
      ].join("\n")
    )
  })
})

describe("what the parse memo hands back is read as its caller named it", () => {
  test('an `if`\'s condition joins a value and a question:  `if its showing and its search is ""` (epic `language` I196)', () => {
    const lines = [
      "a shelf is a thing",
      "a library is a thing:",
      '\t- its "showing" is a shelf',
      '\t- its "search" is text',
      "\t- to look it up:",
      '\t\tif its showing and its search is "":',
      "\t\t\tset x to 1"
    ]
    const [file] = parseSpellProject([{ path: "/Library.spell", contents: lines.join("\n") }]).files
    expect(file!.errors.map((error) => `${error}`)).toEqual([])
    expect(`${file!.compiled}`).toContain('if (this.showing && this.search === "")')
  })
})
