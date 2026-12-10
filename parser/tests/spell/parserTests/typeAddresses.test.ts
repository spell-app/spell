/**
 * A type carries its own address and its list's lines, in its own block (epic `data` P67, r11):
 * `it is loaded from "/posts"`, its settings, its id, the lists under each of its things, its actions.
 * - Each new line parsed and compiled into its place's description, the same as the old lines under the place said.
 * - The short form, and its refusal in a file with several places;  the old lines' refusal, and their fix-it.
 * - Spanish:  the same lines, in its words (not OK'd yet, listed for Owen);  its brace naming another type's id,
 *   `{identificador de netlist}` (Q160).
 */
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { core } from "spell/parser/core"
import { SP } from "spell/parser/spell"
import { PlaceForm } from "spell/parser/spell/ingest/PlaceForm"
import { parseSpellProject, runSpell } from "spell/parser/spell/test"

/** `lines` compiled as one file at `path`:  its errors, warnings, and each place's description, as written. */
function compiled(lines: string[], path = "/Work.api.spell") {
  const file = parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
  const places = `${file.compiled}`.match(/core\.place\([\s\S]*?\n\}\)/g) ?? []
  return { errors: file.errors, warnings: file.warnings, places: places.join("\n"), file }
}

/** `lines` with every old form's fix made:  what `spell upgrade` and "Fix it" write. */
function upgraded(lines: string[], path = "/Work.api.spell"): string {
  const text = `${lines.join("\n")}\n`
  const { match } = parseSpellProject([{ path, contents: text }]).files[0]!
  return SP.OldForms.upgraded(text, SP.OldForms.uses({ match, parseText: text } as never))
}

const WORK = 'work is a web server at "https://work.test"'

describe("a type's own lines (epic `data` P67)", () => {
  test("its address, settings, id, lists under it and actions reach its place's description", () => {
    const { errors, places } = compiled([
      WORK,
      "\tcheck it every 5 minutes",
      'a "job" is a thing',
      '\tit is loaded from "/jobs"',
      "\tcheck it every 30 seconds",
      "\twait up to 2 minutes for a reply to start",
      '\tits id is its "job_id"',
      "\tit filters by status",
      "\tit gives up to 50 at a time",
      '\tits "status" is text',
      '\tto complete a job is at "/jobs/{id}/complete"',
      '\tto rename a job, patch to "/jobs/{id}/name"',
      '\tto replace a job, put to "/jobs/{id}"',
      '\tto drop a job, delete at "/jobs/{id}"',
      '\tto restart a job, post to "/jobs/{id}/restart"',
      '\tits notes are loaded from "/jobs/{id}/notes"',
      "\t\tit never changes",
      '\tits "steps" is a list of texts, loaded from "/jobs/{id}/steps"',
      "\t\twait up to 1 minute for a reply"
    ])
    expect(errors).toEqual([])
    expect(places).toContain("checkedEvery: 300")
    expect(places).toContain('complete: "/jobs/{id}/complete"')
    expect(places).toContain('rename: { at: "/jobs/{id}/name", method: "PATCH" }')
    expect(places).toContain('replace: { at: "/jobs/{id}", method: "PUT" }')
    expect(places).toContain('drop: { at: "/jobs/{id}", method: "DELETE" }')
    expect(places).toContain('restart: "/jobs/{id}/restart"')
    expect(places).toContain('listsUnder: { jobs: { notes: "/jobs/{id}/notes", steps: "/jobs/{id}/steps" } }')
    expect(places).toContain("listsUnderPace: { jobs: { notes: { neverChanges: true }, steps: { readWait: 60 } } }")
    expect(places).toMatch(
      /jobs: \{\s*filters: \["status"\],\s*at: "\/jobs",\s*fields: \{ id: "job_id" \},\s*paging: \{ pageSize: 50 \},\s*checkedEvery: 30,\s*readWait: 120/
    )
  })

  test("a brace in its address:  one at a time, by its id, as `are found at` read it (Q141)", () => {
    const { errors, places } = compiled([WORK, 'a "user" is a thing', '\tit is loaded from "/users/{name}"'])
    expect(errors).toEqual([])
    expect(places).toContain('collections: { users: { at: "/users/{id}" } }')
  })

  test("a list and one at a time, at two addresses (Q157)", () => {
    const { errors, places } = compiled([
      WORK,
      'a "user" is a thing',
      '\tit is loaded from "/users/{login}"',
      '\tmany are loaded from "/users"'
    ])
    expect(errors).toEqual([])
    expect(places).toContain('collections: { users: { at: "/users", oneAt: "/users/{id}" } }')
  })

  test("many are loaded from, with no braced address beside it, is refused:  the line to write instead", () => {
    const { errors } = compiled([
      WORK,
      'a "user" is a thing',
      '\tit is loaded from "/people"',
      '\tmany are loaded from "/users"'
    ])
    expect(errors.join("\n")).toContain('For just a list, write this line instead:\nit is loaded from "/users"')
  })

  test("a brace naming another type's id:  a list under each of that type's things (Q159)", () => {
    const nested = compiled([
      WORK,
      '\tnetlists live at "/netlists"',
      '\ta netlist\'s revisions live at "/netlists/{id}/revisions"',
      "\t\tit never changes",
      'a "netlist" is a thing',
      "\tit lives in work",
      '\tits "revisions" is a list of netlist revisions',
      'a "netlist revision" is a thing',
      "\tit lives in work"
    ])
    const ownType = compiled([
      WORK,
      'a "netlist revision" is a thing',
      '\tit is loaded from "/netlists/{netlist\'s id}/revisions"',
      "\tit never changes",
      'a "netlist" is a thing',
      '\tit is loaded from "/netlists"',
      '\tits "revisions" is a list of netlist revisions'
    ])
    expect(ownType.errors).toEqual([])
    expect(ownType.places).toContain('listsUnder: { netlists: { revisions: "/netlists/{id}/revisions" } }')
    expect(ownType.places).toContain("listsUnderPace: { netlists: { revisions: { neverChanges: true } } }")
    expect(SP_PLACES(ownType.file)).toEqual(SP_PLACES(nested.file))
  })

  test("a brace naming a type of several words, its list beside one of them, under two types' things", () => {
    const { errors, places, file } = compiled([
      WORK,
      'a "revision" is a thing',
      '\tit is loaded from "/designs/{netlist inventory entry\'s id}/revisions"',
      '\tit is loaded from "/netlists/{netlist\'s id}/revisions"',
      'a "netlist inventory entry" is a thing',
      '\tit is loaded from "/inventory"',
      '\tits "revisions" is a list of revisions',
      'a "netlist" is a thing',
      '\tit is loaded from "/netlists"',
      '\tits "current revision" is a revision',
      '\tits "revisions" is a list of revisions'
    ])
    expect(errors).toEqual([])
    expect(places).toContain('netlistInventoryEntries: { revisions: "/designs/{id}/revisions" }')
    expect(places).toContain('netlists: { revisions: "/netlists/{id}/revisions" }')
    // the type's place said once, by its first line
    expect(`${file.compiled}`.match(/static savedIn/g)?.length).toBe(3)
  })

  test("a brace naming a type with no list of these is refused, naming the line to add", () => {
    const { errors } = compiled([
      WORK,
      'a "netlist" is a thing',
      '\tit is loaded from "/netlists"',
      'a "netlist revision" is a thing',
      '\tit is loaded from "/netlists/{netlist\'s id}/revisions"'
    ])
    expect(errors.join("\n")).toContain('its "netlist revisions" is a list of netlist revisions')
  })

  test("a paging line under a list under each thing is refused, naming the place's block (Q158)", () => {
    const { errors } = compiled([
      WORK,
      'a "netlist" is a thing',
      '\tit is loaded from "/netlists"',
      '\tits revisions are loaded from "/netlists/{id}/revisions"',
      "\t\tit gives up to 50 at a time"
    ])
    expect(errors.join("\n")).toContain('it gives up to 50 at a time" is about the whole place')
  })

  test("an action of another type, in a type's block, is refused (Q153)", () => {
    const { errors } = compiled([
      WORK,
      'a "booking" is a thing',
      'a "reservation" is a thing',
      '\tit is loaded from "/reservations"',
      '\tto extend a booking is at "/reservations/{id}/extend"'
    ])
    expect(errors.join("\n")).toContain("This is a booking's action, not a reservation's")
  })

  test("the other lines about a type (Q143):  searched at, asked for by, read on startup, a picture", () => {
    const { errors, places } = compiled([
      'library is a web server at "https://library.test"',
      "\tcheck it every 30 seconds",
      'a "book" is a thing',
      "\tit lives in library",
      '\tit is searched at "/search.json"',
      '\tits "cover i" is a picture at "https://covers.test/{id}.jpg"',
      '\tits "cover i" is text',
      'a "forecast" is a thing',
      '\tit is loaded from "/forecast"',
      "\tit is asked for by its latitude and longitude",
      "\tit is read on startup",
      '\tits "latitude" is a number',
      '\tits "longitude" is a number'
    ])
    expect(errors).toEqual([])
    expect(places).toContain('readOnStartup: ["Forecast"]')
    expect(places).toMatch(
      /books: \{\s*at: "\/search\.json",\s*searchedOnly: true,\s*pictures: \{ coverI: "https:\/\/covers\.test\/\{id\}\.jpg" \}/
    )
    expect(places).toContain('forecasts: { at: "/forecast", askedBy: ["latitude", "longitude"] }')
  })
})

describe("the short form, and which place (Q151)", () => {
  test("in a file with one place:  that one", () => {
    const { errors } = compiled([WORK, 'a "job" is a thing', '\tit is loaded from "/jobs"'])
    expect(errors).toEqual([])
  })

  test("in a file with several places:  refused, naming them;  the long form names one", () => {
    const two = [
      'published sheet is a data folder at "picnic@rs/sheet"',
      "\tcheck it every 30 seconds",
      'my inbox is a data folder at "@rs/__inbox"',
      "\tcheck it every 30 seconds",
      'a "listing" is a thing'
    ]
    expect(compiled([...two, '\tit is loaded from "volunteers"']).errors.join("\n")).toContain(
      'This file has more than one place, so say which one, e.g. "it is loaded from the published sheet at ...".  ' +
        "Its places:  published sheet, my inbox"
    )
    const long = compiled([...two, '\tit is loaded from the published sheet at "volunteers"'])
    expect(long.errors).toEqual([])
    expect(long.places).toContain('collections: { listings: { at: "volunteers" } }')
  })

  test("a type in two places is refused (Q149)", () => {
    const { errors } = compiled([
      'published sheet is a data folder at "picnic@rs/sheet"',
      "\tcheck it every 30 seconds",
      'my inbox is a data folder at "@rs/__inbox"',
      "\tcheck it every 30 seconds",
      'a "listing" is a thing',
      '\tit is loaded from the published sheet at "volunteers"',
      '\tit is loaded from the my inbox at "volunteers"'
    ])
    expect(errors.join("\n")).toContain("A type lives in one place, and this one lives in the published sheet already")
  })

  test("a type's line in a type that lives in no place is refused, saying what to add", () => {
    const { errors } = compiled(['a "job" is a thing', "\tcheck it every 30 seconds"])
    expect(errors.join("\n")).toContain('a job lives in no place:  add "it is loaded from ..." to its block')
  })
})

describe("an old line for a typed list, in its place's block (Q144)", () => {
  const OLD = [
    WORK,
    "\t// By hand:  the queue's own address",
    '\tjobs live at "/jobs"',
    "\t\tcheck it every 30 seconds",
    '\tto complete a job is at "/jobs/{job_id}/complete"',
    '\t\tits "why" is text',
    '\ta job\'s notes live at "/jobs/{id}/notes"',
    '\ta job\'s id is its "job_id"',
    '\tthe server status lives at "/status"',
    '\tbackups live at "/backups"',
    'a "job" is a thing',
    "\tit lives in work",
    '\tits "notes" is a list of texts',
    'a "server status" is a thing'
  ]

  test("is an error at once, quoting the whole new line;  a list with no type, or ONE thing, stays", () => {
    const { errors } = compiled(OLD)
    expect(errors).toHaveLength(4)
    expect(errors[0]).toBe(
      "3:1 A job's address goes in its own block now.\n" +
        'Under a "job" is a thing, write this line, and delete this one:\n' +
        'it is loaded from "/jobs"\n' +
        "  Spell 0.10 changed this on 2026-12-04, and from Spell 0.10 on it's an error.  Fix it to run your program."
    )
    expect(errors[1]).toContain('to complete a job is at "/jobs/{id}/complete"')
    expect(errors[3]).toContain('its id is its "job_id"')
  })

  test("its fix moves each line into the type's block, its notes and lines under it with it", () => {
    expect(upgraded(OLD)).toBe(
      [
        WORK,
        '\tthe server status lives at "/status"',
        '\tbackups live at "/backups"',
        'a "job" is a thing',
        "\t// By hand:  the queue's own address",
        '\tit is loaded from "/jobs"',
        "\tcheck it every 30 seconds",
        '\tits "notes" is a list of texts, loaded from "/jobs/{id}/notes"',
        '\tto complete a job is at "/jobs/{id}/complete"',
        '\t\tits "why" is text',
        '\tits id is its "job_id"',
        'a "server status" is a thing',
        ""
      ].join("\n")
    )
    expect(compiled(upgraded(OLD).split("\n")).errors).toEqual([])
  })

  test("a type declared in another file keeps its old line:  there's no block here to move it to", () => {
    const { files } = parseSpellProject([
      { path: "/Work.api.spell", contents: `${WORK}\n\tjobs live at "/jobs"\n` },
      { path: "/Job.spell", contents: 'a "job" is a thing\n\tit lives in work\n' }
    ])
    expect(files.flatMap(({ errors }) => errors).join("\n")).not.toContain("goes in its own block")
  })
})

describe("Spanish (not OK'd yet)", () => {
  test("the same lines, in its words", () => {
    const { errors, places } = compiled(
      [
        'trabajo es un servidor web en "https://work.test"',
        "\tse revisa cada 5 minutos",
        'un "encargo" es una cosa',
        '\tse carga desde "/jobs/{login}"',
        '\tmuchos se cargan desde "/jobs"',
        '\tsu identificador se llama "login"',
        '\tsus "notas" se cargan desde "/jobs/{id}/notes"',
        '\tpara cerrar un encargo, envía a "/jobs/{id}/close"',
        '\tpara renombrar un encargo, cambia en "/jobs/{id}/name"'
      ],
      "/Trabajo.api.es.spell"
    )
    expect(errors).toEqual([])
    expect(places).toContain('listsUnder: { encargos: { notas: "/jobs/{id}/notes" } }')
    expect(places).toContain('cerrar: "/jobs/{id}/close"')
    expect(places).toContain('renombrar: { at: "/jobs/{id}/name", method: "PATCH" }')
    expect(places).toMatch(/encargos: \{\s*at: "\/jobs",\s*fields: \{ id: "login" \},\s*oneAt: "\/jobs\/\{id\}"/)
  })
  test("a brace naming another type's id, `{identificador de netlist}`:  the same place as the one-line form (Q160)", () => {
    const oneLine = compiled(
      [
        'trabajo es un servidor web en "https://work.test"',
        'un "netlist" es una cosa',
        '\tse carga desde "/netlists"',
        '\tsus "revisiones" es una lista de revisiones de netlist, cargada desde "/netlists/{id}/revisions"',
        "\t\tnunca cambia",
        'una "revisión de netlist" es una cosa',
        "\tvive en trabajo"
      ],
      "/Trabajo.api.es.spell"
    )
    const ownType = compiled(
      [
        'trabajo es un servidor web en "https://work.test"',
        'una "revisión de netlist" es una cosa',
        '\tse carga desde "/netlists/{identificador de netlist}/revisions"',
        "\tnunca cambia",
        'un "netlist" es una cosa',
        '\tse carga desde "/netlists"',
        '\tsus "revisiones" es una lista de revisiones de netlist'
      ],
      "/Trabajo.api.es.spell"
    )
    expect(oneLine.errors).toEqual([])
    expect(ownType.errors).toEqual([])
    expect(ownType.places).toContain('listsUnder: { netlistes: { revisiones: "/netlists/{id}/revisions" } }')
    expect(ownType.places).toContain("listsUnderPace: { netlistes: { revisiones: { neverChanges: true } } }")
    expect(SP_PLACES(ownType.file)).toEqual(SP_PLACES(oneLine.file))
  })

  test("a brace naming a type with no list of these is refused in Spanish, naming the line to add", () => {
    const { errors } = compiled(
      [
        'trabajo es un servidor web en "https://work.test"',
        'un "netlist" es una cosa',
        '\tse carga desde "/netlists"',
        'una "revisión de netlist" es una cosa',
        '\tse carga desde "/netlists/{identificador de netlist}/revisions"'
      ],
      "/Trabajo.api.es.spell"
    )
    expect(errors.join("\n")).toContain('sus "revisiones de netlist" es una lista de revisiones de netlist')
  })

  test("its fix moves a list under each thing into its own type's block, with Spanish's brace (Q160)", () => {
    const old = [
      'trabajo es un servidor web en "https://work.test"',
      '\tlas revisiones de un netlist están en "/netlists/{id}/revisions"',
      'un "netlist" es una cosa',
      "\tvive en trabajo",
      '\tsus "revisiones" es una lista de revisiones de netlist',
      'una "revisión de netlist" es una cosa',
      "\tvive en trabajo"
    ]
    const text = upgraded(old, "/Trabajo.api.es.spell")
    expect(text).toBe(
      [
        'trabajo es un servidor web en "https://work.test"',
        'un "netlist" es una cosa',
        "\tvive en trabajo",
        '\tsus "revisiones" es una lista de revisiones de netlist',
        'una "revisión de netlist" es una cosa',
        '\tse carga desde "/netlists/{identificador de netlist}/revisions"',
        ""
      ].join("\n")
    )
    expect(compiled(text.split("\n"), "/Trabajo.api.es.spell").errors).toEqual([])
  })
})

describe("where a list's rows are, in its type's block (epic `data` I86)", () => {
  afterEach(() => void vi.unstubAllGlobals())
  const STATUS = 'status page is a web server at "https://status.test"'

  test("each type its own, the place's line the default for a list that says none", () => {
    const { errors, places } = compiled([
      STATUS,
      '\tits rows are in "results"',
      'a "status incident" is a thing',
      '\tit is loaded from "/api/status"',
      '\tits rows are in "incidents"',
      'a "status node" is a thing',
      '\tit is loaded from "/api/status"',
      '\tits rows are in the "items" of its "systems"',
      'a "status note" is a thing',
      '\tit is loaded from "/api/notes"'
    ])
    expect(errors).toEqual([])
    expect(places).toContain('rowsIn: "results"')
    expect(places).toMatch(/statusIncidents: \{ at: "\/api\/status", rowsIn: "incidents" \}/)
    expect(places).toMatch(/statusNodes: \{ at: "\/api\/status", rowsIn: "systems\.items" \}/)
    expect(places).toMatch(/statusNotes: \{ at: "\/api\/notes" \}/)
  })

  test("read:  one answer, each list from its own field, one with none from the place's", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ results: [{ id: "r1", name: "Result" }], incidents: [{ id: "i1", name: "Outage" }] })
    )
    core.resetRuntime()
    const types = runSpell([
      STATUS,
      '\tits rows are in "results"',
      'a "status incident" is a thing',
      '\tit is loaded from "/api/status"',
      '\tits rows are in "incidents"',
      '\tits "name" is text',
      'a "status result" is a thing',
      '\tit is loaded from "/api/status"',
      '\tits "name" is text'
    ])("StatusIncident, StatusResult") as Record<string, new () => unknown>
    const names = async (Type: new () => unknown) =>
      (await core.savedThings(Type)).items.map((each) => (each as { name: string }).name)
    expect(await names(types.StatusIncident!)).toEqual(["Outage"])
    expect(await names(types.StatusResult!)).toEqual(["Result"])
  })

  test("the place's line in the new words and the old read the same", () => {
    const now = compiled([STATUS, '\tits rows are in "results"'])
    const old = compiled([STATUS, '\tits rows are its "results"'])
    expect(now.errors).toEqual([])
    expect(old.errors).toEqual([])
    expect(now.places).toBe(old.places)
    expect(now.places).toContain('rowsIn: "results"')
  })

  test("Spanish:  the same line, in a type's block", () => {
    const { errors, places } = compiled(
      [
        'página de estado es un servidor web en "https://status.test"',
        'un "incidente" es una cosa',
        '\tse carga desde "/api/status"',
        '\tsus filas están en "incidents"'
      ],
      "/Estado.api.es.spell"
    )
    expect(errors).toEqual([])
    expect(places).toMatch(/incidentes: \{ at: "\/api\/status", rowsIn: "incidents" \}/)
  })

  const OLD = [
    STATUS,
    '\tstatus incidents live at "/api/status"',
    '\t\tits rows are in "incidents"',
    'a "status incident" is a thing',
    "\tit lives in status page"
  ]

  test("under a list's live at line:  refused, pointing at the type's block", () => {
    const { errors } = compiled(OLD)
    const said = errors.join("\n")
    expect(said).toContain(
      "This line names the part of the server's reply that holds the status incidents.  " +
        'It goes under the status incident itself now, not under "status incidents live at".\n' +
        'Under a "status incident" is a thing, right after "it is loaded from", add this line, then delete the line you\'re on:\n' +
        'its rows are in "incidents"\n' +
        "Or type spell lint --fix in a terminal, and Spell moves it for you."
    )
  })

  test("its fix moves it into the type's block with its list's address", () => {
    const text = upgraded(OLD)
    expect(text).toBe(
      [
        STATUS,
        'a "status incident" is a thing',
        '\tit is loaded from "/api/status"',
        '\tits rows are in "incidents"',
        ""
      ].join("\n")
    )
    const fixed = compiled(text.split("\n"))
    expect(fixed.errors).toEqual([])
    expect(fixed.places).toMatch(/statusIncidents: \{ at: "\/api\/status", rowsIn: "incidents" \}/)
  })

  test("a type declared in another file:  refused, saying where it goes", () => {
    const { files } = parseSpellProject([
      { path: "/Status.api.spell", contents: `${OLD.slice(0, 3).join("\n")}\n` },
      { path: "/Incident.spell", contents: `${OLD.slice(3).join("\n")}\n` }
    ])
    expect(files[0]!.errors.join("\n")).toContain(
      'It goes under the status incident itself now, not under "status incidents live at":  ' +
        "add it to the status incident's own block, then delete the line you're on."
    )
  })
})

/** Each place `file` compiles to, and each type's `savedIn`, as plain data:  what `--form-only` compares. */
function SP_PLACES(file: { compiled: unknown }): string[] {
  return PlaceForm.placesIn(`${file.compiled}`)
}
