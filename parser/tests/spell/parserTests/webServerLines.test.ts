/**
 * What a web server's lines say, really run:  compiled spell, on `core`, reading a fake server (epic `data` P18).
 * - Wrapped lists, next pages, an id that's an address, a number written as text, a type of several words.
 * - The whole of `spell place ingest`, which writes these lines:  `tests/spell/ingest/PlaceIngest.test.ts`.
 */
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { RestPlace } from "spell/places"
import { core } from "spell/parser/core"
import { parseSpellProject, runSpell } from "spell/parser/spell/test"

/** A server, by address. */
function serve(routes: Record<string, unknown>): string[] {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = `${input instanceof Request ? input.url : input instanceof URL ? input.href : input}`
    asked.push(url)
    const route = routes[url]
    return route === undefined ? new Response("no", { status: 404 }) : Response.json(route)
  })
  return asked
}

/** Each thing of `Class`, whole:  nothing compiled here reads its fields, so it would ask for none of them. */
async function read(Class: unknown): Promise<Array<Record<string, unknown>>> {
  delete (Class as { savedIn: { select?: unknown } }).savedIn.select
  return (await core.savedThings(Class as new () => unknown)).items as Array<Record<string, unknown>>
}

const HOST = "https://web.test"

afterEach(() => void vi.unstubAllGlobals())

describe("the lines", () => {
  test("compile, in either language, for the whole place", () => {
    const lines = [
      `stars is a web server at "${HOST}":`,
      `\t- its rows are its "results"`,
      `\t- its next page is its "next"`
    ]
    const { compiled, errors } = parseSpellProject([{ path: "/T.spell", contents: `${lines.join("\n")}\n` }]).files[0]!
    expect(errors).toEqual([])
    expect(compiled).toContain(`rowsIn: "results"`)
    expect(compiled).toContain(`nextPageIn: "next"`)
    const es = [
      `estrellas es un servidor web en "${HOST}":`,
      `\t- sus filas están en "results"`,
      `\t- su página siguiente está en "next"`
    ]
    const spanish = parseSpellProject([{ path: "/T.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors).toEqual([])
    expect(spanish.compiled).toContain(`nextPageIn: "next"`)
  })

  test("a list inside its answer, every page of it, with ids that are addresses", async () => {
    const asked = serve({
      [`${HOST}/moves`]: { next: `${HOST}/moves?page=2`, results: [{ name: "a", url: `${HOST}/moves/1` }] },
      [`${HOST}/moves?page=2`]: { next: null, results: [{ name: "b", url: `${HOST}/moves/2` }] }
    })
    core.resetRuntime()
    const { Move } = runSpell([
      `dex is a web server at "${HOST}":`,
      `\t- its id is its "url"`,
      `\t- its rows are its "results"`,
      `\t- its next page is its "next"`,
      `a "move" is a thing:`,
      `\t- it lives in the dex`,
      `\t- its "name" is text`
    ])("Move")
    const moves = await read(Move)
    expect(moves.map(({ name }) => name)).toEqual(["a", "b"])
    expect(moves.map(({ id }) => id)).toEqual([`${HOST}/moves/1`, `${HOST}/moves/2`])
    expect(asked).toHaveLength(2)
  })

  test("a number written as text reads as a number, a word for none as nothing;  anything else is nothing, warned of once;  a null is nothing (epic `data` P23)", async () => {
    serve({
      [`${HOST}/people`]: [
        { id: 1, height: "172", mass: "1,358", weird: "30-165", planet: null },
        { id: 2, height: "unknown", mass: "n/a", weird: "4", planet: "Tatooine" }
      ]
    })
    core.resetRuntime()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const { Person } = runSpell([
      `stars is a web server at "${HOST}"`,
      `a "person" is a thing:`,
      `\t- it lives in the stars`,
      `\t- its "height" is a number`,
      `\t- its "mass" is a number`,
      `\t- its "weird" is a number`,
      `\t- its "planet" is text`
    ])("Person")
    const [first, second] = await read(Person)
    expect([first!.height, first!.mass, first!.weird]).toEqual([172, 1358, undefined])
    expect([second!.height, second!.mass, second!.weird]).toEqual([undefined, undefined, 4])
    expect(first!.planet).toBe("")
    expect(second!.planet).toBe("Tatooine")
    expect(warn.mock.calls.flat().join("\n")).toMatch(/weird/)
    expect(warn.mock.calls.flat().join("\n")).not.toMatch(/planet/)
    warn.mockRestore()
  })

  test("a type of several words finds what its line says", async () => {
    serve({ [`${HOST}/forms`]: [{ id: 1, name: "moss" }] })
    core.resetRuntime()
    const { LifeForm } = runSpell([
      `dex is a web server at "${HOST}":`,
      `\t- life forms live at "/forms"`,
      `a "life form" is a thing:`,
      `\t- it lives in the dex`,
      `\t- its "name" is text`
    ])("LifeForm")
    expect((await read(LifeForm)).map(({ name }) => name)).toEqual(["moss"])
  })

  test("a field by quoted words, for those the plain form stops at", () => {
    const { compiled, errors } = parseSpellProject([
      {
        path: "/T.spell",
        contents: `dex is a web server at "${HOST}":\n\t- a ship's "cost in credits" is its "cost_in_credits"\na "ship" is a thing:\n\t- it lives in the dex\n\t- its "cost in credits" is text\n`
      }
    ]).files[0]!
    expect(errors).toEqual([])
    expect(compiled).toContain(`costInCredits: "cost_in_credits"`)
  })
})

describe("RestPlace", () => {
  test("a thing whose id is an address is at that address", async () => {
    const asked = serve({ [`${HOST}/people/1`]: { url: `${HOST}/people/1`, name: "Luke" } })
    const place = new RestPlace({ url: HOST, allCollections: { fields: { id: "url" } } })
    const rows = await place.getMany("people", [`${HOST}/people/1`], {})
    // its id's field is still itself too (epic `data` P28)
    expect(rows).toEqual([{ id: `${HOST}/people/1`, url: `${HOST}/people/1`, name: "Luke" }])
    expect(asked).toEqual([`${HOST}/people/1`])
  })

  test("what's said of every collection gives way to a collection's own", async () => {
    serve({ [`${HOST}/a`]: { rows: [{ key: 1 }] }, [`${HOST}/b`]: { inside: [{ key: 2, name: "x" }] } })
    const place = new RestPlace({
      url: HOST,
      allCollections: { rowsAt: "rows", fields: { id: "key" } },
      collections: { b: { rowsAt: "inside", fields: { title: "name" } } }
    })
    expect((await place.list("a", {}, {})).rows).toEqual([{ id: 1, key: 1 }])
    expect((await place.list("b", {}, {})).rows).toEqual([{ id: 2, key: 2, title: "x" }])
  })
})

describe("what a server can do, said in its lines (epic `data` I35)", () => {
  /** A place of `lines`, and a recipe saved in it, its `Recipe` class ready to read. */
  function recipeIn(...lines: string[]) {
    return runSpell([
      `cookbook is a web server at "${HOST}":`,
      ...lines,
      `a "recipe" is a thing:`,
      `\t- it lives in the cookbook`,
      `\t- its "title" is text`,
      `\t- its "cuisine" is text`
    ])("Recipe").Recipe as { savedIn: { select?: unknown } }
  }

  test("every page, by a count and a position:  a page with fewer than it asked for was the last", async () => {
    const asked = serve({
      [`${HOST}/recipes?limit=2&offset=0`]: [
        { id: 1, title: "a" },
        { id: 2, title: "b" }
      ],
      [`${HOST}/recipes?limit=2&offset=2`]: [{ id: 3, title: "c" }]
    })
    core.resetRuntime()
    const Recipe = recipeIn(
      `\t- its next page is asked for with "limit" and "offset"`,
      `\t- it gives up to 2 at a time`
    )
    expect((await read(Recipe)).map(({ title }) => title)).toEqual(["a", "b", "c"])
    expect(asked).toHaveLength(2)
  })

  test("its questions go by the names it calls them", async () => {
    const asked = serve({ [`${HOST}/recipes?per=2&from=0`]: [{ id: 1, title: "a" }] })
    core.resetRuntime()
    const Recipe = recipeIn(`\t- its next page is asked for with "per" and "from"`, `\t- it gives up to 2 at a time`)
    expect(await read(Recipe)).toHaveLength(1)
    expect(asked).toEqual([`${HOST}/recipes?per=2&from=0`])
  })

  test("pages by number, from 1 unless it says", async () => {
    const asked = serve({
      [`${HOST}/recipes?per_page=2&page=1`]: [{ id: 1 }, { id: 2 }],
      [`${HOST}/recipes?per_page=2&page=2`]: [{ id: 3 }]
    })
    core.resetRuntime()
    const Recipe = recipeIn(
      `\t- its next page is asked for by number with "per_page" and "page"`,
      `\t- it gives up to 2 at a time`
    )
    expect(await read(Recipe)).toHaveLength(3)
    expect(asked).toHaveLength(2)
    const zero = serve({ [`${HOST}/recipes?size=2&page=0`]: [{ id: 1 }] })
    core.resetRuntime()
    const FromZero = recipeIn(
      `\t- its next page is asked for by number with "size" and "page", counting from 0`,
      `\t- it gives up to 2 at a time`
    )
    expect(await read(FromZero)).toHaveLength(1)
    expect(zero).toEqual([`${HOST}/recipes?size=2&page=0`])
  })

  test("only a position, or only a page's number:  on until a page comes back empty", async () => {
    const asked = serve({
      [`${HOST}/recipes?start=0`]: [{ id: 1 }, { id: 2 }],
      [`${HOST}/recipes?start=2`]: []
    })
    core.resetRuntime()
    expect(await read(recipeIn(`\t- its next page is asked for with "start"`))).toHaveLength(2)
    expect(asked).toHaveLength(2)
    const pages = serve({ [`${HOST}/recipes?p=1`]: [{ id: 1 }], [`${HOST}/recipes?p=2`]: [] })
    core.resetRuntime()
    expect(await read(recipeIn(`\t- its next page is asked for by number with "p"`))).toHaveLength(1)
    expect(pages).toHaveLength(2)
  })

  test("the last row's id, until its answer says there's no more, in either language", async () => {
    const asked = serve({
      [`${HOST}/recipes?limit=2`]: { data: [{ id: "a" }, { id: "b" }], has_more: true },
      [`${HOST}/recipes?limit=2&starting_after=b`]: { data: [{ id: "c" }], has_more: false }
    })
    core.resetRuntime()
    const Recipe = recipeIn(
      `\t- its rows are its "data"`,
      `\t- it gives up to 2 at a time`,
      `\t- its next page is asked for with "limit" and the last id as "starting_after", until its "has_more" is no`
    )
    expect((await read(Recipe)).map(({ id }) => id)).toEqual(["a", "b", "c"])
    expect(asked).toHaveLength(2)
    const es = [
      `recetario es un servidor web en "${HOST}":`,
      `\t- su página siguiente se pide con "limit" y el último id como "starting_after", hasta que su "has_more" sea no`
    ]
    const spanish = parseSpellProject([{ path: "/C.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors).toEqual([])
    expect(spanish.compiled).toContain(`param: "starting_after"`)
    expect(spanish.compiled).toContain(`moreIn: "has_more"`)
  })

  test("a token in its answer goes back by what it calls that, in either language", async () => {
    const asked = serve({
      [`${HOST}/recipes`]: { items: [{ id: 1 }], nextPageToken: "abc" },
      [`${HOST}/recipes?pageToken=abc`]: { items: [{ id: 2 }] }
    })
    core.resetRuntime()
    const Recipe = recipeIn(
      `\t- its rows are its "items"`,
      `\t- its next page is its "nextPageToken", sent back as "pageToken"`
    )
    expect(await read(Recipe)).toHaveLength(2)
    expect(asked).toHaveLength(2)
    const es = [
      `recetario es un servidor web en "${HOST}":`,
      `\t- su página siguiente está en "nextPageToken", devuelta como "pageToken"`
    ]
    const spanish = parseSpellProject([{ path: "/C.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors).toEqual([])
    expect(spanish.compiled).toContain(`nextPageSentAs: "pageToken"`)
  })

  test.each([
    [`"per_page" and "page"`, /count pages, not rows/],
    [`"pageSize" and "pageNumber"`, /count pages, not rows/],
    [`"page"`, /count pages, not rows/],
    [`"limit" and "cursor"`, /A cursor comes from its answer/],
    [`"pageToken"`, /A cursor comes from its answer/],
    [`"skip" and "take"`, /How many comes first.*with "take" and "skip"/],
    [`"$skip" and "$top"`, /How many comes first/],
    [`"start" and "rows"`, /How many comes first/]
  ])("asked for with %s won't compile, saying what to write", (names, message) => {
    const lines = [`cookbook is a web server at "${HOST}":`, `\t- its next page is asked for with ${names}`]
    const { errors } = parseSpellProject([{ path: "/C.spell", contents: `${lines.join("\n")}\n` }]).files[0]!
    expect(errors.join("\n")).toMatch(message)
  })

  test("by number the wrong way round won't compile, in either language", () => {
    const lines = [
      `cookbook is a web server at "${HOST}":`,
      `\t- its next page is asked for by number with "page" and "per_page"`
    ]
    const { errors } = parseSpellProject([{ path: "/C.spell", contents: `${lines.join("\n")}\n` }]).files[0]!
    expect(errors.join("\n")).toMatch(/with "per_page" and "page"/)
    const es = [
      `recetario es un servidor web en "${HOST}":`,
      `\t- su página siguiente se pide por número con "page" y "per_page"`
    ]
    const spanish = parseSpellProject([{ path: "/C.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors.join("\n")).toMatch(/con "per_page" y "page"/)
  })

  test("the count and the position the wrong way round won't compile, saying which comes first", () => {
    const lines = [`cookbook is a web server at "${HOST}":`, `\t- its next page is asked for with "offset" and "limit"`]
    const { errors } = parseSpellProject([{ path: "/C.spell", contents: `${lines.join("\n")}\n` }]).files[0]!
    expect(errors.join("\n")).toMatch(/How many comes first.*with "limit" and "offset"/)
  })

  test("a filter and a sort it says it can do are asked of it;  one it doesn't, it isn't", async () => {
    const asked = serve({
      [`${HOST}/recipes?cuisine=thai&order=-title`]: [{ id: 1, title: "a", cuisine: "thai" }],
      [`${HOST}/recipes`]: [{ id: 1, title: "a", cuisine: "thai" }]
    })
    core.resetRuntime()
    const Recipe = recipeIn(`\t- it filters by cuisine`, `\t- it sorts by title with "order"`)
    delete Recipe.savedIn.select
    await core.savedThings(Recipe as never, {
      filter: { cuisine: "thai" },
      sort: [{ field: "title", descending: true }]
    })
    expect(asked).toEqual([`${HOST}/recipes?cuisine=thai&order=-title`])
    await core.savedThings(Recipe as never, { filter: { title: "a" } })
    expect(asked[1]).toEqual(`${HOST}/recipes`)
  })

  test("every field, in either language;  a field of two words is joined, as in a search's", () => {
    const compiledFrom = (path: string, lines: string[]) =>
      parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
    const { compiled, errors } = compiledFrom("/C.spell", [
      `cookbook is a web server at "${HOST}":`,
      `\t- it filters by every field`,
      `\t- it sorts by every field with "order"`
    ])
    expect(errors).toEqual([])
    expect(compiled).toContain(`filters: "every field"`)
    expect(compiled).toContain(`sorts: "every field"`)
    expect(compiled).toContain(`sortedWith: "order"`)
    const spanish = compiledFrom("/C.es.spell", [
      `recetario es un servidor web en "${HOST}":`,
      `\t- filtra por todos los campos`,
      `\t- ordena por todos los campos con "order"`
    ])
    expect(spanish.errors).toEqual([])
    expect(spanish.compiled).toContain(`filters: "every field"`)
    expect(spanish.compiled).toContain(`sortedWith: "order"`)
    const joined = compiledFrom("/D.spell", [`cookbook is a web server at "${HOST}":`, `\t- it filters by cook-time`])
    expect(joined.errors).toEqual([])
    expect(joined.compiled).toContain(`filters: ["cookTime"]`)
  })

  test("only the fields it uses are asked for, by what it calls that", async () => {
    const asked = serve({ [`${HOST}/recipes?response_fields=title%2Cid`]: [{ id: 1, title: "a" }] })
    core.resetRuntime()
    const Recipe = recipeIn(`\t- it gives only the fields named in "response_fields"`)
    Recipe.savedIn.select = ["title"]
    await core.savedThings(Recipe as never)
    expect(asked).toEqual([`${HOST}/recipes?response_fields=title%2Cid`])
  })

  test("read only:  a write won't compile, in either language", () => {
    const lines = [
      `cookbook is a web server at "${HOST}":`,
      `\t- it is read only`,
      `a "recipe" is a thing:`,
      `\t- it lives in the cookbook`,
      `\t- its "title" is text`,
      `\t- to rename:`,
      `\t\tset its title to "x"`
    ]
    const { errors } = parseSpellProject([{ path: "/C.spell", contents: `${lines.join("\n")}\n` }]).files[0]!
    expect(errors.join("\n")).toMatch(/read only/)
    const es = [
      `recetario es un servidor web en "${HOST}":`,
      `\t- es de solo lectura`,
      `una "receta" es una cosa:`,
      `\t- vive en el recetario`,
      `\t- su "titulo" es texto`,
      `\t- para renombrar:`,
      `\t\tponer su titulo a "x"`
    ]
    const spanish = parseSpellProject([{ path: "/C.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors.join("\n")).toMatch(/solo lectura/)
  })
})

describe("a server that searches (epic `data` P26, T70)", () => {
  /** A place that searches names, a type in it, and a search for it, as a program writes them. */
  const SEARCHING = [
    `dex is a web server at "${HOST}":`,
    `\t- its rows are its "results"`,
    `\t- it searches names and titles with "search"`,
    `a "move" is a thing:`,
    `\t- it lives in the dex`,
    `\t- its "name" is text`,
    `\t- its "power" is a number`,
    `to find moves (words as text):`,
    `\treturn every move where its name includes words`
  ]

  test("a where it can search for asks the server, still checking what comes back;  no warning that it reads every page", () => {
    const { compiled, errors, warnings } = parseSpellProject([
      { path: "/T.spell", contents: `${SEARCHING.join("\n")}\n` }
    ]).files[0]!
    expect(errors).toEqual([])
    expect(compiled).toContain(`searches: { param: "search", fields: ["names", "titles"] }`)
    expect(compiled).toContain(
      `core.filter(yield core.savedThings(Move, { search: { name: words } }, "looks through"), (move) => core.includes(move.name, words))`
    )
    expect(warnings.join("\n")).not.toContain("looks through them here")
  })

  test("a where on a field it doesn't search stays here only when it says so, else it's an error naming what stays", () => {
    const lines = [...SEARCHING.slice(0, -1), `\treturn every move where its power is greater than 3`]
    const { errors } = parseSpellProject([{ path: "/T.spell", contents: `${lines.join("\n")}\n` }]).files[0]!
    expect(errors.join("\n")).toContain(`The server doesn't support this filter:  its power is greater than 3.`)
    lines[lines.length - 1] += ", filtered here"
    const { compiled, errors: none } = parseSpellProject([{ path: "/T.spell", contents: `${lines.join("\n")}\n` }])
      .files[0]!
    expect(none).toEqual([])
    expect(compiled).not.toContain("search: {")
  })

  test("in Spanish too", () => {
    const es = [
      `pokedex es un servidor web en "${HOST}":`,
      `\t- sus filas están en "results"`,
      `\t- busca nombres con "search"`
    ]
    const spanish = parseSpellProject([{ path: "/T.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors).toEqual([])
    expect(spanish.compiled).toContain(`searches: { param: "search", fields: ["nombres"] }`)
  })

  test("when it runs, the text goes as the server's parameter, and one page comes back", async () => {
    const asked = serve({
      [`${HOST}/moves?search=sky`]: { results: [{ id: "1", name: "Skyfall" }] }
    })
    core.resetRuntime()
    const { Move } = runSpell(SEARCHING.slice(0, 6))("Move")
    delete (Move as { savedIn: { select?: unknown } }).savedIn.select
    const found = await core.savedThings(Move as new () => unknown, { search: { name: "sky" } })
    expect((found.items as Array<{ name: string }>).map(({ name }) => name)).toEqual(["Skyfall"])
    expect(asked).toEqual([`${HOST}/moves?search=sky`])
  })
})

describe("GitHub's way (epic `data` P28)", () => {
  /** A server whose answers carry headers:  each route its body and headers;  what's asked, with its key if any. */
  function serveWithHeaders(routes: Record<string, { body: unknown; headers?: Record<string, string> }>) {
    const asked: Array<{ url: string; key: string | null }> = []
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = `${input instanceof Request ? input.url : input instanceof URL ? input.href : input}`
      asked.push({ url, key: new Headers(init?.headers).get("authorization") })
      const route = routes[url]
      return route === undefined ? new Response("no", { status: 404 }) : Response.json(route.body, route)
    })
    return asked
  }

  const LINES = [
    `github is a web server at "${HOST}":`,
    `\t- it is optionally authenticated with the secret "GITHUB_TOKEN"`,
    `\t- its next page is in its "Link" header`,
    `\t- contributors live at "/repos/solidjs/solid/contributors"`,
    `a "contributor" is a thing:`,
    `\t- it lives in github`,
    `\t- its "login" is text`
  ]
  const PAGE_2 = `${HOST}/repositories/1/contributors?page=2`
  const ROUTES = {
    [`${HOST}/repos/solidjs/solid/contributors`]: {
      body: [{ id: 1, login: "ryansolid" }],
      headers: { link: `<${PAGE_2}>; rel="next", <${PAGE_2}>; rel="last"` }
    },
    [PAGE_2]: { body: [{ id: 2, login: "thetarnav" }], headers: { link: `<${HOST}/x?page=1>; rel="prev"` } }
  }

  test("the lines compile, in either language:  a key taken when it's set needs no server side", () => {
    const { compiled, errors, warnings } = parseSpellProject([{ path: "/G.spell", contents: `${LINES.join("\n")}\n` }])
      .files[0]!
    expect(errors).toEqual([])
    expect(String(warnings)).not.toMatch(/server side/)
    expect(compiled).toContain(`keyNamed: "GITHUB_TOKEN"`)
    expect(compiled).toContain(`keyIfSet: true`)
    expect(compiled).toContain(`nextPageInLink: true`)
    const es = [
      `github es un servidor web en "${HOST}":`,
      `\t- se autentica opcionalmente con el secreto "GITHUB_TOKEN"`,
      `\t- su página siguiente está en su cabecera "Link"`
    ]
    const spanish = parseSpellProject([{ path: "/G.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors).toEqual([])
    expect(spanish.compiled).toContain(`keyIfSet: true`)
    expect(spanish.compiled).toContain(`nextPageInLink: true`)
  })

  test("where a key goes, in either language (T73):  a header's name or the address's question, each compiled", () => {
    const compiled = (lines: string[], path = "/G.spell") => {
      const { compiled, errors, warnings } = parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
      return { compiled, errors: errors.join("\n"), warnings: warnings.join("\n") }
    }
    const en = (line: string, key = true) => [
      `cookbook is a web server at "${HOST}":`,
      ...(key ? [`\t- it is authenticated with the secret "COOKBOOK_KEY"`] : []),
      `\t- ${line}`
    ]
    expect(compiled(en(`its secret goes in its "X-Api-Key" header`)).compiled).toContain(
      `keyGoes: { header: "X-Api-Key" }`
    )
    expect(compiled(en(`its secret goes in the address as "api_key"`)).compiled).toContain(
      `keyGoes: { inAddress: "api_key" }`
    )
    expect(compiled(en(`its secret goes in its "Not a header" header`)).errors).toMatch(/can't be a header's name/)
    expect(compiled(en(`its secret goes in the address as "two words"`)).errors).toMatch(/can't be asked in an address/)
    expect(compiled(en(`its secret goes in its "X-Api-Key" header`, false)).warnings).toMatch(/no line names one/)
    const es = (line: string) => [
      `recetario es un servidor web en "${HOST}":`,
      `\t- se autentica con el secreto "CLAVE"`,
      `\t- ${line}`
    ]
    expect(compiled(es(`su secreto va en su cabecera "X-Api-Key"`), "/G.es.spell").compiled).toContain(
      `keyGoes: { header: "X-Api-Key" }`
    )
    expect(compiled(es(`su secreto va en la dirección como "api_key"`), "/G.es.spell").compiled).toContain(
      `keyGoes: { inAddress: "api_key" }`
    )
  })

  test("the old words still read, the same, with a warning naming the new line, in either language", () => {
    const compiled = (lines: string[], path = "/G.spell") => {
      const { compiled, errors, warnings } = parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
      return { compiled, errors: errors.join("\n"), warnings: warnings.join("\n") }
    }
    const place = (path: string, head: string, old: string, now: string) => {
      const was = compiled([head, `\t- ${old}`], path)
      const is = compiled([head, `\t- ${now}`], path)
      expect(was.errors).toBe("")
      // where it was declared aside:  the old line is a different length
      const placed = (code: string) => code.replace(/defined: "[^"]*"/g, "")
      expect(placed(was.compiled)).toBe(placed(is.compiled))
      expect(was.warnings).toContain(`"${now}"`)
      expect(is.warnings).not.toContain(old)
    }
    const en = `cookbook is a web server at "${HOST}":`
    place("/G.spell", en, `its key is the secret "COOKBOOK_KEY"`, `it is authenticated with the secret "COOKBOOK_KEY"`)
    place(
      "/G.spell",
      en,
      `its optional key is the secret "COOKBOOK_KEY"`,
      `it is optionally authenticated with the secret "COOKBOOK_KEY"`
    )
    place(
      "/G.spell",
      en,
      `its token comes from "https://auth.acme.test/token", made with the secret "ACME_API_KEY"`,
      `it is authenticated with a token from "https://auth.acme.test/token", made with the secret "ACME_API_KEY"`
    )
    place("/G.spell", en, `its key goes in its "X-Api-Key" header`, `its secret goes in its "X-Api-Key" header`)
    place("/G.spell", en, `its key goes in the address as "api_key"`, `its secret goes in the address as "api_key"`)
    expect(compiled([en, `\t- its key is "sk_live_abc"`]).errors).toMatch(/authenticated with the secret/)
    expect(compiled([en, `\t- it is authenticated with "sk_live_abc"`]).errors).toMatch(/authenticated with the secret/)
    const es = `recetario es un servidor web en "${HOST}":`
    place("/G.es.spell", es, `su clave es el secreto "CLAVE"`, `se autentica con el secreto "CLAVE"`)
    place("/G.es.spell", es, `su clave va en su cabecera "X-Api-Key"`, `su secreto va en su cabecera "X-Api-Key"`)
  })

  test("a next page in any other header won't compile, saying so;  a key it can't do without still needs a server side", () => {
    const lines = [`github is a web server at "${HOST}":`, `\t- its next page is in its "X-Next" header`]
    const { errors } = parseSpellProject([{ path: "/G.spell", contents: `${lines.join("\n")}\n` }]).files[0]!
    expect(errors.join("\n")).toMatch(/said in a "Link" header, not "X-Next"/)
    const needed = [`github is a web server at "${HOST}":`, `\t- it is authenticated with the secret "GITHUB_TOKEN"`]
    const { warnings } = parseSpellProject([{ path: "/G.spell", contents: `${needed.join("\n")}\n` }]).files[0]!
    expect(String(warnings)).toMatch(/needs a small server side/)
  })

  test("every page, by its Link header;  with no key set, each request goes without", async () => {
    const asked = serveWithHeaders(ROUTES)
    core.resetRuntime()
    const { Contributor } = runSpell(LINES)("Contributor")
    expect((await read(Contributor)).map(({ login }) => login)).toEqual(["ryansolid", "thetarnav"])
    expect(asked.map(({ url }) => url)).toEqual([`${HOST}/repos/solidjs/solid/contributors`, PAGE_2])
    expect(asked.map(({ key }) => key)).toEqual([null, null])
  })

  test("a key that goes in the address goes there, in a running program (T73)", async () => {
    const asked = serveWithHeaders({
      [`${HOST}/repos/solidjs/solid/contributors?api_key=t0ken`]: { body: [{ login: "ryansolid" }] }
    })
    core.resetRuntime().keyFrom = (name) => (name === "GITHUB_TOKEN" ? "t0ken" : undefined)
    const { Contributor } = runSpell([
      `${LINES[0]}`,
      `\t- its secret goes in the address as "api_key"`,
      ...LINES.slice(1)
    ])("Contributor")
    expect((await read(Contributor)).map(({ login }) => login)).toEqual(["ryansolid"])
    expect(asked.map(({ key }) => key)).toEqual([null])
  })

  test("a page size by another name asks for it there (T112), in either language", async () => {
    const lines = [
      ...LINES.slice(0, 2),
      `\t- it gives up to 100 at a time, asked for with "per_page"`,
      ...LINES.slice(2)
    ]
    const { compiled } = parseSpellProject([{ path: "/G.spell", contents: `${lines.join("\n")}\n` }]).files[0]!
    expect(compiled).toContain('pageSizeAskedWith: "per_page"')
    const es = [`github es un servidor web en "${HOST}":`, `\t- da hasta 100 a la vez, pedidos con "per_page"`]
    const spanish = parseSpellProject([{ path: "/G.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors).toEqual([])
    expect(spanish.compiled).toContain('pageSizeAskedWith: "per_page"')
  })

  test("a link column's one parent:  a list of one id reads as the thing it names (T63)", async () => {
    serveWithHeaders({
      [`${HOST}/recipes`]: {
        body: [
          { id: "r-1", parent: ["b-1"] },
          { id: "r-2", parent: [] }
        ]
      },
      [`${HOST}/books/b-1`]: { body: { id: "b-1", title: "Joy of Cooking" } }
    })
    core.resetRuntime()
    const { Recipe } = runSpell([
      `github is a web server at "${HOST}":`,
      `a "book" is a thing:`,
      `\t- it lives in github`,
      `\t- its "title" is text`,
      `a "recipe" is a thing:`,
      `\t- it lives in github`,
      `\t- its "parent" is a book`,
      `\t- to name its parent:`,
      `\t\treturn the title of its parent`
    ])("Recipe")
    const [one, two] = (await read(Recipe)) as unknown as Array<{ nameItsParent(): Promise<string> }>
    expect(await one!.nameItsParent()).toBe("Joy of Cooking")
    await expect(two!.nameItsParent()).resolves.toBeFalsy()
  })

  test("a graphql server's version line:  each read asks for it, and an update sends it back (T19)", async () => {
    const bodies: string[] = []
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const body = init.body as string
      bodies.push(body)
      const node = { id: "r-1", title: "Soup", version: 3 }
      return Response.json(
        body.includes("mutation")
          ? { data: { changeRecipe: { ...node, version: 4 } } }
          : { data: { recipes: { edges: [{ node }], pageInfo: { hasNextPage: false } } } }
      )
    })
    core.resetRuntime()
    const { Recipe } = runSpell([
      `cookbook is a graphql server at "${HOST}/graphql":`,
      `\t- its version is its "version"`,
      `a "recipe" is a thing:`,
      `\t- it lives in cookbook`,
      `\t- its "title" is text`
    ])("Recipe")
    const [recipe] = await read(Recipe)
    expect(bodies[0]).toMatch(/\bversion\b/)
    recipe!.title = "Mine"
    await vi.waitFor(() => expect(bodies).toHaveLength(2))
    expect(JSON.parse(bodies[1]!).variables.input).toEqual({ title: "Mine", version: 3 })
  })

  test("with the key set where it runs, it goes on each request", async () => {
    const asked = serveWithHeaders(ROUTES)
    core.resetRuntime().keyFrom = (name) => (name === "GITHUB_TOKEN" ? "t0ken" : undefined)
    const { Contributor } = runSpell(LINES)("Contributor")
    await read(Contributor)
    expect(asked.map(({ key }) => key)).toEqual(["Bearer t0ken", "Bearer t0ken"])
  })

  test("a field that's its id is still itself too:  a user's login", async () => {
    serveWithHeaders({ [`${HOST}/users/ryansolid`]: { body: { login: "ryansolid", name: "Ryan" } } })
    core.resetRuntime()
    const { User } = runSpell([
      `github is a web server at "${HOST}":`,
      `\t- users are found at "/users/{name}"`,
      `\t- a user's id is its "login"`,
      `a "user" is a thing:`,
      `\t- it lives in github`,
      `\t- its "login" is text`,
      `\t- its "name" is text`
    ])("User")
    const user = (await core.savedThingWithId(User as never, "ryansolid")) as unknown as Record<string, unknown>
    expect([user.id, user.login, user.name]).toEqual(["ryansolid", "ryansolid", "Ryan"])
  })
})

describe("the place kinds' other words", () => {
  const errorsOf = (contents: string) => parseSpellProject([{ path: "/Lines.spell", contents }]).files[0]!.errors

  test("an atmosphere space's address has to be a space's", () => {
    expect(errorsOf('family cookbook is an atmosphere space at "at://did:plc:abc/space/family"')).toEqual([])
    expect(errorsOf('family cookbook is an atmosphere space at "https://example.com"').join()).toMatch(/isn't a space/)
  })

  test("reading an atmosphere space says it can't be reached yet", async () => {
    const { Note } = runSpell([
      'family cookbook is an atmosphere space at "at://did:plc:abc/space/family"',
      "a note is a thing",
      "\t- it is saved in family cookbook"
    ])("Note")
    await expect(read(Note)).rejects.toThrow(/atmosphere space.*can't reach those yet/)
  })

  test("a whole-list read of a searching server by its plural:  all, the, or nothing", () => {
    const lines = (read: string) =>
      errorsOf(
        [
          'met museum is a web server at "https://met.test"',
          '\t- it searches everything with "q"',
          "an artwork is a thing",
          "\t- it lives in met museum",
          "a shelf is a thing",
          '\t- its "search" is text',
          `\t- to look:  return ${read}`
        ].join("\n")
      )
    expect(lines("all artworks matching its search")).toEqual([])
    expect(lines("artworks which match its search")).toEqual([])
  })

  test("which match:  still refused for a place that doesn't search", () => {
    const errors = errorsOf(
      [
        'met museum is a web server at "https://met.test"',
        "an artwork is a thing",
        "\t- it lives in met museum",
        "a shelf is a thing",
        '\t- its "search" is text',
        "\t- to look:  return artworks which match its search"
      ].join("\n")
    )
    expect(errors.join()).toMatch(/search/)
  })

  test("settings stored on this device, for each tab", () => {
    expect(errorsOf("scratch is stored on this device, for each tab")).toEqual([])
    expect(errorsOf("settings is stored on this device")).toEqual([])
    expect(errorsOf("settings is a database on this device")).toEqual([])
  })
})

describe("the checks that moved to compile (epic `data` P42)", () => {
  const compiled = (contents: string) => parseSpellProject([{ path: "/Lines.spell", contents }]).files[0]!

  test("a quoted name with a number in it", () => {
    const { errors, compiled: code } = compiled(
      [
        "a book is a thing:",
        '\t- its "isbn 10" is text',
        '\t- its "top 3 movies" is text',
        "\t- to f:  return its isbn 10",
        "\t- to g:  return the top 3 movies of it"
      ].join("\n")
    )
    expect(errors).toEqual([])
    expect(code).toContain("return this.isbn10")
    expect(code).toContain("return this.top3Movies")
  })

  test("an operation named create is refused, on a type:  it would run as each one is made", () => {
    const lines = (operation: string) =>
      compiled(
        [
          `films is a web server at "${HOST}":`,
          `\t- ${operation}`,
          "a recipe is a thing:",
          "\t- it lives in films"
        ].join("\n")
      ).errors
    expect(lines('to create a recipe is at "/recipes"').join()).toMatch(/can't be called "create"/)
    expect(lines('to create is at "/recipes"')).toEqual([])
  })

  test("a place's operation is known above its line", () => {
    const { errors, compiled: code } = compiled(
      [
        "to go with a film:",
        "\trefresh",
        "\tpublish the film",
        "a film is a thing",
        `archive is a web server at "${HOST}":`,
        '\t- to refresh is at "/refresh:all"',
        '\t- to publish a film is at "/publish"'
      ].join("\n")
    )
    expect(errors).toEqual([])
    expect(code).toMatch(/core\.callPlace\(\s*"archive",\s*"refresh",\s*undefined,\s*props\s*\)/)
    const es = parseSpellProject([
      {
        path: "/Lines.es.spell",
        contents: [
          "para ir:",
          "\trefrescar",
          `archivo es un servidor web en "${HOST}":`,
          '\t- para refrescar está en "/r"'
        ].join("\n")
      }
    ]).files[0]!
    expect(es.errors).toEqual([])
  })

  const FILMS = [`films is a web server at "${HOST}":`, "\t- it is read only", '\t- reviews live at "/r"'].join("\n")
  const REVIEW = (drawing: string) =>
    `${FILMS}\na review is a thing:\n\t- it lives in films\n\t- its "title" is text\n\tto draw it:\n\t\t${drawing}`

  test("a form bound to a read-only saved thing is refused", () => {
    expect(compiled(REVIEW('<ui-form value={it}><ui-input name="title"/></ui-form>')).errors.join()).toMatch(
      /read only here/
    )
    expect(compiled(REVIEW('<ui-form value={a draft of it}><ui-input name="title"/></ui-form>')).errors).toEqual([])
    expect(compiled(REVIEW('<ui-form value={it} disabled><ui-input name="title"/></ui-form>')).errors).toEqual([])
  })

  test("a sort key reading a getter that waits, through another's name", () => {
    const shelf = (key: string) =>
      compiled(
        [
          `films is a web server at "${HOST}":`,
          '\t- reviews live at "/r"',
          "a review is a thing:",
          "\t- it lives in films",
          '\t- its "title" is text',
          '\t- its "score" is the number of reviews where its title is "x", filtered here',
          '\t- its "other" is its score',
          '\t- its "plain" is its title',
          "a shelf is a thing:",
          `\t- to f:  return every review, sorted by ${key}, sorted here`
        ].join("\n")
      ).errors
    expect(shelf("its score").join()).toMatch(/can't wait/)
    expect(shelf("its other").join()).toMatch(/can't wait/)
    expect(shelf("other").join()).toMatch(/can't wait/)
    expect(shelf("its plain")).toEqual([])
    expect(shelf("its title")).toEqual([])
  })

  test("if that fails, on a read in an action", () => {
    const { errors, compiled: code } = compiled(
      [
        `films is a web server at "${HOST}":`,
        '\t- reviews live at "/r"',
        "a review is a thing:",
        "\t- it lives in films",
        "to go:",
        "\tset found to every review",
        "\tif that fails:",
        '\t\tprint "Oops"',
        "\tprint found"
      ].join("\n")
    )
    expect(errors).toEqual([])
    expect(code).toContain("let found = undefined")
    expect(code).toContain("found = yield core.savedThings(Review)")
    expect(code).toMatch(/catch \(error\) \{\n\s*core\.console\.log\("Oops"\)/)
    expect(compiled('to go:\n\tif that fails:\n\t\tprint "x"').errors.join()).toMatch(/under the line/)
  })
})
