import { beforeAll, describe, expect, onTestFinished, test, vi } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/** A view whose drawing is `drawing`, inside a `<segment>`, over a list of films;  what it compiles to, and what's wrong. */
function compiled(drawing: string, path = "/Shelf.spell") {
  const contents = [
    'a "film" is a thing:',
    '\tits "title" is text',
    "\tto draw it: <text>{its title}</text>",
    'a "shelf" is a view:',
    '\tits "films" is a list of films',
    "\tto draw it:",
    // in plain Spell a `<for>` is read inside an element:  on a line of its own, a drawing says `for ...`
    "\t\t<segment>",
    drawing.replace(/^/gm, "\t"),
    "\t\t</segment>"
  ].join("\n")
  const [file] = parseSpellProject([{ path, contents }]).files
  return { code: file!.compiled, errors: file!.errors }
}

describe("<for>", () => {
  beforeAll(registerTestComponentPack)

  test("a plain <for film in films>:  a plain loop", () => {
    const { code, errors } = compiled(`\t\t<for film in its films>\n\t\t\t<text>{its title}</text>\n\t\t</for>`)
    expect(errors).toEqual([])
    expect(code).toContain("drawEach")
  })

  test("for its films names its item", () => {
    const { code, errors } = compiled(`\t\t<for its films>\n\t\t\t<text>{the title of film}</text>\n\t\t</for>`)
    expect(errors).toEqual([])
    expect(code).toContain("(film)")
  })

  test("<for its films /> draws each itself", () => {
    const { code, errors } = compiled(`\t\t<for its films />`)
    expect(errors).toEqual([])
    expect(code).toContain("core.drawThing(film)")
  })

  test("attributes become riders", () => {
    const { code, errors } = compiled(
      `\t\t<for its films title="The Films" as="cards" columns="4" doubling loading="Scanning..." empty="None" paging="pages" failed="Lost" />`
    )
    expect(errors).toEqual([])
    expect(code).toContain("core.drawRead")
    expect(code).toContain('"The Films"')
    expect(code).toContain('columns: "4"')
    expect(code).toContain("Scanning...")
  })

  test("page-size says how many at a time", () => {
    const { code, errors } = compiled(`\t\t<for its films paging="pages" page-size="12" />`)
    expect(errors).toEqual([])
    expect(code).toMatch(/pageSize:[^,]*12/)
  })

  test("loading={no}", () => {
    const { code, errors } = compiled(`\t\t<for its films loading={no} />`)
    expect(errors).toEqual([])
    expect(code).toContain("waiting")
  })

  test("a flag first is an error", () => {
    const { errors } = compiled(`\t\t<for its films as="cards" />\n\t\t<for films doubling as="cards" />`)
    expect(JSON.stringify(errors)).toContain("doubling")
  })

  test("a table takes cells", () => {
    const { code, errors } = compiled(
      `\t\t<for its films as="table" celled>\n\t\t\t<cell "Name">{its title}</cell>\n\t\t</for>`
    )
    expect(errors).toEqual([])
    expect(code).toContain('"data-column"')
    expect(JSON.stringify(compiled(`\t\t<for its films as="table" />`).errors)).toContain("columns")
  })

  test("a table's head is drawn from its cells as written:  each heading its cell's name, alignment and sort", () => {
    const { code, errors } = compiled(
      `\t\t<for its films as="table">\n\t\t\t<cell "Name" align="right" sort="title" id="n">{its title}</cell>\n\t\t\t<cell "Year">{its title}</cell>\n\t\t</for>`
    )
    expect(errors).toEqual([])
    const items = code!.slice(code!.indexOf("items:"))
    expect(items).toContain('h("ui-row", { "data-header-row": true }')
    expect(items).toContain('h("ui-cell", { align: "right", sort: "title", "data-key": "Name" }, "Name")')
    expect(items).toContain('h("ui-cell", { "data-key": "Year" }, "Year")')
  })

  test('what a cell puts slot="head" is drawn once, in its column\'s head;  the rest in each row', () => {
    const body = [
      '\t\t<for film in its films as="table" sortable>',
      '\t\t\t<cell "" sort="title">',
      '\t\t\t\t<checkbox slot="head" aria-label="Select all" />',
      '\t\t\t\t<checkbox aria-label={"Select " + its title} />',
      "\t\t\t</cell>",
      '\t\t\t<cell "Title">{its title}</cell>',
      "\t\t</for>"
    ].join("\n")
    const { code, errors } = compiled(body)
    expect(errors).toEqual([])
    const [each, items] = code!.split("items:")
    // in the head:  the tick box, no longer slotted;  a head holding a control doesn't sort
    expect(items).toContain('"data-sortable": "false"')
    expect(items).toMatch(/"aria-label": "Select all"/)
    expect(items).not.toContain("slot")
    expect(items).not.toContain('sort: "title"')
    expect(items).toContain('h("ui-cell", { "data-key": "Title" }, "Title")')
    // in each row:  the other tick box alone
    expect(each).not.toContain("Select all")
    expect(each).toContain("Select ${film.title}")
  })

  test('nothing slot="head":  the head is the cell\'s name', () => {
    const { code } = compiled(
      `\t\t<for its films as="table">\n\t\t\t<cell "Title"><text slot="side">{its title}</text></cell>\n\t\t</for>`
    )
    expect(code!.split("items:")[1]).toContain('h("ui-cell", { "data-key": "Title" }, "Title")')
  })

  test("a <row> around a table's cells:  its attributes, worked out for each item, on that item's row", () => {
    const body = [
      '\t\t<for film in its films as="table" selectable>',
      '\t\t\t<row link={"/films/" + its title} color="red">',
      '\t\t\t\t<cell "Title">{its title}</cell>',
      "\t\t\t</row>",
      "\t\t</for>"
    ].join("\n")
    const { code, errors } = compiled(body)
    expect(errors).toEqual([])
    const [each, items] = code!.split("items:")
    expect(each).toMatch(/\(film\) => h\("ui-row", \{ link: \(\) => `\/films\/\$\{film\.title\}`, color: "red" \}/)
    expect(items).toContain('h("ui-cell", { "data-key": "Title" }, "Title")')
  })

  test("a <row> beside other tags:  an error, saying so", () => {
    const body = [
      '\t\t<for film in its films as="table">',
      "\t\t\t<row>",
      '\t\t\t\t<cell "Title">{its title}</cell>',
      "\t\t\t</row>",
      '\t\t\t<cell "Year">{its title}</cell>',
      "\t\t</for>"
    ].join("\n")
    expect(JSON.stringify(compiled(body).errors)).toContain("put every <cell> inside one")
  })

  describe("several <row>s an item, sharing the columns", () => {
    /** A films table whose body is `rows`, each line indented under the `<for>`. */
    const table = (...rows: string[]) =>
      compiled(
        ['\t\t<for film in its films as="table">', ...rows.map((row) => `\t\t\t${row}`), "\t\t</for>"].join("\n")
      )

    test("the item is a row of rows:  the first row's attributes on it, its rows after it;  the first row's cells the head", () => {
      const { code, errors } = table(
        '<row link={"/films/" + its title}>',
        '\t<cell "Title" rows="2">{its title}</cell>',
        '\t<cell "Year">{its title}</cell>',
        "</row>",
        "<if its title is not nothing>",
        "\t<row>",
        '\t\t<cell columns="1">{its title}</cell>',
        "\t</row>",
        "</if>"
      )
      expect(errors).toEqual([])
      const [each, items] = code!.split("items:")
      expect(each).toContain('h("ui-row", { link: () => `/films/${film.title}`, "data-item-rows": true }),')
      expect(each).toMatch(/h\("ui-row",\s*h\("ui-cell", \{ "data-column": "Title", rows: "2" \}/)
      expect(each).toContain('core.drawIf(() => film.title !== undefined, () => h("ui-row", { "data-row": "2" }')
      // the head:  the first row's cells, never what a cell covers below
      expect(items).toContain('h("ui-cell", { "data-key": "Title" }, "Title")')
      expect(items).toContain('h("ui-cell", { "data-key": "Year" }, "Year")')
      expect(items).not.toContain("rows")
    })

    test("an <if>'s branches share their place, only one drawn:  the row after them follows the longest", () => {
      const { code, errors } = table(
        '<row>\n\t\t\t\t<cell "Title" rows="3">{its title}</cell>\n\t\t\t\t<cell "Year">{its title}</cell>\n\t\t\t</row>',
        "<if its title is not nothing>",
        "\t<row><cell>{its title}</cell></row>",
        "<otherwise>",
        "\t<row><cell>{its title}</cell></row>",
        "</if>",
        "<row><cell>{its title}</cell></row>"
      )
      expect(errors).toEqual([])
      const each = code!.split("items:")[0]!
      expect(each.match(/"data-row": "2"/g)).toHaveLength(2)
      expect(each.match(/"data-row": "3"/g)).toHaveLength(1)
    })

    test("a named cell in a later row goes under its column, and makes no head", () => {
      const { code, errors } = table(
        '<row>\n\t\t\t\t<cell "Title">{its title}</cell>\n\t\t\t\t<cell "Year">{its title}</cell>\n\t\t\t</row>',
        '<row>\n\t\t\t\t<cell "Year" sort="year">{its title}</cell>\n\t\t\t</row>'
      )
      expect(errors).toEqual([])
      const items = code!.split("items:")[1]!
      expect(items.match(/"data-key"/g)).toHaveLength(2)
      expect(items).not.toContain("sort")
    })

    /** The errors of a films table whose body is `rows`, as "line:column message". */
    const errorsOf = (...rows: string[]) => table(...rows).errors.map(String)

    test("a name the first row doesn't have:  on the cell's line", () => {
      const errors = errorsOf(
        '<row>\n\t\t\t\t<cell "Title">{its title}</cell>\n\t\t\t</row>',
        '<row>\n\t\t\t\t<cell "Owner">{its title}</cell>\n\t\t\t</row>'
      )
      expect(errors).toEqual([
        expect.stringMatching(
          /^13:\d+ This <cell> goes under "Owner", and the first <row> has no column by that name:  use one of "Title", or take the name out to fill the next column$/
        )
      ])
    })

    test("a name under a column a cell above covers:  on the cell's line", () => {
      const errors = errorsOf(
        '<row>\n\t\t\t\t<cell "Title" rows="2">{its title}</cell>\n\t\t\t\t<cell "Year">{its title}</cell>\n\t\t\t</row>',
        '<row>\n\t\t\t\t<cell "Title">{its title}</cell>\n\t\t\t</row>'
      )
      expect(errors).toEqual([
        expect.stringMatching(
          /^14:\d+ This <cell> goes under "Title", which a cell above already covers \(rows="2"\):  put it under another column, or make that cell's rows smaller$/
        )
      ])
    })

    test("a later row wider than the table, counting what's covered from above:  on the row's line", () => {
      const errors = errorsOf(
        '<row>\n\t\t\t\t<cell "Title" rows="2">{its title}</cell>\n\t\t\t\t<cell "Year">{its title}</cell>\n\t\t\t</row>',
        '<row>\n\t\t\t\t<cell columns="2">{its title}</cell>\n\t\t\t</row>'
      )
      expect(errors).toEqual([
        expect.stringMatching(
          /^13:\d+ This <row> covers 3 columns, and the table has 2:  take a cell out, or make a cell's columns smaller$/
        )
      ])
    })

    test("a cell covering more rows than its item has:  on the cell's line", () => {
      const errors = errorsOf('<row>\n\t\t\t\t<cell "Title" rows="2">{its title}</cell>\n\t\t\t</row>')
      expect(errors).toEqual([
        expect.stringMatching(
          /^10:\d+ This <cell> covers 2 rows, and its item has 1 left:  make its rows smaller, or add a <row> under it$/
        )
      ])
    })

    test("an <if> around the first row, or a bare cell in an <if> beside the rows:  each item's rows hold every cell", () => {
      const message = "<row>s are each item's rows:  put every <cell> inside one, with nothing beside them"
      const ifFirst = ["<if its title is not nothing>", '\t<row><cell "Title">{its title}</cell></row>', "</if>"]
      expect(JSON.stringify(table(...ifFirst).errors)).toContain(message)
      const bareInIf = [
        '<row><cell "Title">{its title}</cell></row>',
        "<if its title is not nothing>",
        "\t<cell>{its title}</cell>",
        "</if>"
      ]
      expect(JSON.stringify(table(...bareInIf).errors)).toContain(message)
    })
  })

  test("a fixed table's heads carry their cells' width, min-width and columns:  its columns are read from them", () => {
    const body = `\t\t<for its films as="table" fixed single-line>\n\t\t\t<cell "Name" columns="2" min-width="8em">{its title}</cell>\n\t\t\t<cell "Year" width="14em">{its title}</cell>\n\t\t</for>`
    const { code, errors } = compiled(body)
    expect(errors).toEqual([])
    const [each, items] = code!.split("items:")
    expect(each).toContain('columns: "2", "min-width": "8em"')
    expect(items).toContain('h("ui-table", { fixed: true, "single-line": true }')
    expect(items).toContain('h("ui-cell", { columns: "2", "min-width": "8em", "data-key": "Name" }, "Name")')
    expect(items).toContain('h("ui-cell", { width: "14em", "data-key": "Year" }, "Year")')
  })

  test("cells an inner <for> makes:  their heads made by a loop of their own in the head, over the same list", () => {
    const contents = [
      'a "film" is a thing:',
      '\tits "title" is text',
      'a "shelf" is a view:',
      '\tits "films" is a list of films',
      '\tits "fields" is a list of text',
      "\tto draw it:",
      "\t\t<segment>",
      '\t\t\t<for film in its films as="table" sortable>',
      '\t\t\t\t<cell "Title">{its title}</cell>',
      "\t\t\t\t<for field in the shelf's fields>",
      '\t\t\t\t\t<cell "" sort={field} align="right" class="x">{field}</cell>',
      "\t\t\t\t</for>",
      "\t\t\t</for>",
      "\t\t</segment>"
    ].join("\n")
    const [file] = parseSpellProject([{ path: "/Shelf.spell", contents }]).files
    expect(file!.errors).toEqual([])
    const [each, items] = file!.compiled!.split("items:")
    expect(each).toContain("core.drawRead(() => this.fields, (field) =>")
    expect(items).toContain('h("ui-cell", { "data-key": "Title" }, "Title")')
    // the head's own loop, each head's sort worked out for its field;  `class` isn't one a head takes;  a cell with no
    // name is headed by what it sorts by (epic `data-explorer` P3)
    expect(items).toContain(
      'core.drawEach(this.fields, (field) => h("ui-cell", { sort: () => field, align: "right", "data-key": "" }, () => field))'
    )
  })

  test("a <row> around cells an inner <for> makes:  the head's loop made all the same, the row each item's", () => {
    const contents = [
      'a "film" is a thing:',
      '\tits "title" is text',
      'a "shelf" is a view:',
      '\tits "films" is a list of films',
      '\tits "fields" is a list of text',
      "\tto draw it:",
      "\t\t<segment>",
      '\t\t\t<for film in its films as="table" sortable>',
      '\t\t\t\t<row color="red">',
      "\t\t\t\t\t<for field in the shelf's fields>",
      '\t\t\t\t\t\t<cell "" sort={field}>{field}</cell>',
      "\t\t\t\t\t</for>",
      "\t\t\t\t</row>",
      "\t\t\t</for>",
      "\t\t</segment>"
    ].join("\n")
    const [file] = parseSpellProject([{ path: "/Shelf.spell", contents }]).files
    expect(file!.errors).toEqual([])
    const [each, items] = file!.compiled!.split("items:")
    expect(each).toContain('h("ui-row", { color: "red" }')
    expect(each).toContain("core.drawEach(this.fields, (field) =>")
    expect(items).toContain('h("ui-row", { "data-header-row": true }')
    expect(items).toContain(
      'core.drawEach(this.fields, (field) => h("ui-cell", { sort: () => field, "data-key": "" }, () => field))'
    )
  })

  test("a head reading a page's value that waits draws it as a drawing does:  never `await` in its rider", () => {
    const contents = [
      'a "film" is a thing:',
      '\tits "title" is text',
      'a "shelf" is a view:',
      '\tits "films" is a list of films',
      '\tits "total" is:',
      "\t\tpause for 1 sec",
      "\t\treturn 3",
      "\tto draw it:",
      "\t\t<segment>",
      '\t\t\t<for film in its films as="table">',
      '\t\t\t\t<cell "Title"><text slot="head">{the total} films</text>{its title}</cell>',
      "\t\t\t</for>",
      "\t\t</segment>"
    ].join("\n")
    const [file] = parseSpellProject([{ path: "/Shelf.spell", contents }]).files
    expect(file!.errors).toEqual([])
    const items = file!.compiled!.split("items:")[1]!
    expect(items).not.toContain("await")
    expect(items).toContain("this.total")
  })

  test("for stars from 1 to 240", () => {
    const { code, errors } = compiled(`\t\t<for stars from 1 to 240>\n\t\t\t<text>{star}</text>\n\t\t</for>`)
    expect(errors).toEqual([])
    expect(code).toContain("(star)")
  })

  test("a bare empty after is stays in the phrase;  an = with spaces too", () => {
    const words = compiled(`\t\t<for its films>\n\t\t\t<if its title is empty><text>x</text></>\n\t\t</for>`)
    expect(words.errors).toEqual([])
    const { errors } = compiled(`\t\t<for film in its films where it is empty />`)
    expect(JSON.stringify(errors)).not.toContain("attributes of")
    expect(JSON.stringify(errors)).not.toContain("hide")
  })

  test("<failed> in a body is what shows when it fails;  each draws as its body says", () => {
    const { code, errors } = compiled(
      `\t\t<for film in its films>\n\t\t\t<text>x</text>\n\t\t\t<failed><text>Lost</text></failed>\n\t\t</for>`
    )
    expect(errors).toEqual([])
    // no `the error` in it:  no parameter
    expect(code).toContain("failed: () =>")
  })

  test("<failed> in a body reads the error:  the failure's words, as an element's <failed> does (I121)", () => {
    const { code, errors } = compiled(
      `\t\t<for film in its films>\n\t\t\t<text>x</text>\n\t\t\t<failed><text>Lost:  {the error}</text></failed>\n\t\t</for>`
    )
    expect(errors).toEqual([])
    expect(code).toMatch(/failed: \(error\) =>[^]*"Lost:  ", \(\) => error/)
  })

  test("<loading> and <empty> in a body are slots too, each drawing what it holds (epic `data` T127)", () => {
    const { code, errors } = compiled(
      `\t\t<for film in its films>\n\t\t\t<text>x</text>\n\t\t\t<loading><text>Waiting</text></loading>\n\t\t\t<empty><text>None yet</text></empty>\n\t\t</for>`
    )
    expect(errors).toEqual([])
    expect(code).toContain("none: () =>")
    expect(code).toContain("waiting")
    expect(code).toContain("Waiting")
    expect(code).toContain("None yet")
  })

  test("for each stays an accepted spelling", () => {
    const { code, errors } = compiled(`\t\t<for each film in its films>\n\t\t\t<text>x</text>\n\t\t</for>`)
    expect(errors).toEqual([])
    expect(code).toContain("core.drawEach")
  })

  test("Spanish:  para, its attributes and its slots", () => {
    const contents = [
      'una "película" es una cosa:',
      '\tsu "título" es texto',
      "\tpara dibujarla: <texto>{su título}</texto>",
      'un "estante" es una vista:',
      '\tsus "películas" es una lista de películas',
      "\tpara dibujarlo:",
      "\t\t<segmento>",
      '\t\t\t<para sus películas título="Las películas" como="tarjetas" columnas="4" cargando="Buscando..." vacío ocultar-vacío />',
      "\t\t\t<para estrellas de 1 a 240>",
      "\t\t\t\t<texto>{estrella}</texto>",
      "\t\t\t</para>",
      "\t\t</segmento>"
    ].join("\n")
    const [file] = parseSpellProject([{ path: "/Estante.es.spell", contents }]).files
    expect(file!.errors).toEqual([])
    expect(file!.compiled).toContain("core.drawRead")
    expect(file!.compiled).toContain("es-tarjetas")
    expect(file!.compiled).toContain("(estrella)")
  })

  test("Spanish:  a table's cell puts slot=\"cabeza\" in its column's head", () => {
    const contents = [
      'una "película" es una cosa:',
      '\tsu "título" es texto',
      'un "estante" es una vista:',
      '\tsus "películas" es una lista de películas',
      "\tpara dibujarlo:",
      "\t\t<segmento>",
      '\t\t\t<para película en sus películas como="tabla">',
      '\t\t\t\t<celda "Título"><texto slot="cabeza">Todas</texto>{su título}</celda>',
      "\t\t\t</para>",
      "\t\t</segmento>"
    ].join("\n")
    const [file] = parseSpellProject([{ path: "/Estante.es.spell", contents }]).files
    expect(file!.errors).toEqual([])
    const [each, items] = file!.compiled!.split("items:")
    expect(items).toContain("Todas")
    expect(each).not.toContain("Todas")
  })

  test("Spanish:  several <fila>s an item, a cell's columnas and filas counted as written", () => {
    /** The errors of a Spanish films table whose body is `rows`. */
    const errorsOf = (...rows: string[]) => {
      const contents = [
        'una "película" es una cosa:',
        '\tsu "título" es texto',
        'un "estante" es una vista:',
        '\tsus "películas" es una lista de películas',
        "\tpara dibujarlo:",
        "\t\t<segmento>",
        '\t\t\t<para película en sus películas como="tabla">',
        ...rows.map((row) => `\t\t\t\t${row}`),
        "\t\t\t</para>",
        "\t\t</segmento>"
      ].join("\n")
      return parseSpellProject([{ path: "/Estante.es.spell", contents }]).files[0]!.errors.map(String)
    }
    // Spell UI's Spanish for a cell's `columns` and `rows`, as its pack says them in the editor
    const words: Record<string, string> = { columns: "columnas", rows: "filas" }
    const spelled = vi
      .spyOn(SP.ComponentPacks, "attributeNameFor")
      .mockImplementation((tag, attribute, language) =>
        tag === "ui-cell" && language === "es" ? words[attribute] : undefined
      )
    onTestFinished(() => spelled.mockRestore())
    const first = '<fila><celda "Título" filas="2">{su título}</celda><celda "Año">{su título}</celda></fila>'
    expect(errorsOf(first, "<fila><celda>{su título}</celda></fila>")).toEqual([])
    expect(errorsOf(first, '<fila><celda columnas="2">{su título}</celda></fila>')).toEqual([
      expect.stringContaining("Esta <fila> ocupa 3 columnas, y la tabla tiene 2")
    ])
  })

  test("<film/> in a loop of films is this film", () => {
    const { code, errors } = compiled(`\t\t<for its films>\n\t\t\t<film/>\n\t\t</for>`)
    expect(errors).toEqual([])
    expect(code).toContain("core.drawThing(film)")
  })

  test("<film/> beside other markup in an element is this film, in braces (epic `atmosphere` T48)", () => {
    const body = `\t\t<for its films>\n\t\t\t<button>\n\t\t\t\t<film/>\n\t\t\t\t<text>Pick</text>\n\t\t\t</button>\n\t\t</for>`
    const { code, errors } = compiled(body)
    expect(errors).toEqual([])
    expect(code).toMatch(/h\("ui-button",[^]*\(\) => core\.drawThing\(film\)/)
  })
})

describe("a <for> on a drawing's own line (epic `language` I73)", () => {
  beforeAll(registerTestComponentPack)

  /** A shelf whose drawing is `lines`, each on a line of its own. */
  function drawn(...lines: string[]) {
    const contents = [
      'a "film" is a thing:',
      '\tits "title" is text',
      "\tto draw it: <text>{its title}</text>",
      'a "shelf" is a view:',
      '\tits "films" is a list of films',
      "\tto draw it:",
      ...lines.map((line) => `\t\t${line}`)
    ].join("\n")
    const [file] = parseSpellProject([{ path: "/Shelf.spell", contents }]).files
    return { code: file!.compiled, errors: file!.errors }
  }

  test("alone, with a body:  the drawing is the loop", () => {
    const { code, errors } = drawn("<for film in its films>", "\t<text>{its title}</text>", "</for>")
    expect(errors).toEqual([])
    expect(code).toContain('return core.drawEach(this.films, (film) => h("ui-text", () => film.title))')
  })

  test("alone, drawing each itself", () => {
    const { code, errors } = drawn("<for its films />")
    expect(errors).toEqual([])
    expect(code).toContain("return core.drawEach(this.films, (film) => core.drawThing(film))")
  })

  test("with riders:  a read, as `for its films` lines are", () => {
    const { code, errors } = drawn('<for its films loading="Scanning..." />')
    expect(errors).toEqual([])
    expect(code).toContain("return core.drawRead(")
    expect(code).toContain("Scanning...")
  })

  test("`loading` says the loader's words, or names a look:  `while waiting say`, drawn as the look here", () => {
    expect(drawn('<for its films loading="Loading Films..." />').code).toContain('waitingSay: () => "Loading Films..."')
    // a skeleton's shape, in `SkeletonText`'s words:  parsed as it compiles
    expect(drawn('<for its films loading="skeleton: 5 line paragraph" />').code).toContain(
      'waitingSay: () => "{\\"look\\":\\"skeleton\\",\\"skeleton\\":{\\"parts\\":[{\\"shape\\":\\"paragraph\\",\\"lines\\":5}]}}"'
    )
    expect(drawn('<for its films loading="skeleton: 5 rows" />').errors.join("\n")).toMatch(/rows/)
    expect(drawn("<for its films loading={no} />").code).toContain("waiting: () => {}")
  })

  test("returned:  the loop", () => {
    const { code, errors } = drawn("return <for its films />")
    expect(errors).toEqual([])
    expect(code).toContain("return core.drawEach(this.films, (film) => core.drawThing(film))")
  })

  test("in an if's branch:  that branch's loop", () => {
    const { code, errors } = drawn("if its films is empty", "\t<text>none</text>", "otherwise", "\t<for its films />")
    expect(errors).toEqual([])
    expect(code).toContain("else return core.drawEach(this.films, (film) => core.drawThing(film))")
  })

  test("after a line that draws nothing", () => {
    const { code, errors } = drawn("set its films to its films", "<for its films />")
    expect(errors).toEqual([])
    expect(code).toContain("return core.drawEach(this.films, (film) => core.drawThing(film))")
  })
})

describe("<for>'s attributes and slots read as the drawing does", () => {
  beforeAll(registerTestComponentPack)

  test("its, in a title or a <failed>, is the drawing's, not the item's", () => {
    const contents = [
      'a "film" is a thing:',
      '\tits "title" is text',
      "\tto draw it: <text>{its title}</text>",
      'a "shelf" is a view:',
      '\tits "films" is a list of films',
      '\tits "heading" is text',
      "\tto draw it:",
      "\t\t<segment>",
      "\t\t\t<for its films title={its heading}>",
      "\t\t\t\t<text>{its title}</text>",
      "\t\t\t\t<failed><text>{its heading}</text></failed>",
      "\t\t\t</for>",
      "\t\t</segment>"
    ].join("\n")
    const [file] = parseSpellProject([{ path: "/Shelf.spell", contents }]).files
    expect(file!.errors).toEqual([])
    expect(file!.compiled).toContain("film.title")
    expect(file!.compiled).toContain("label: () => this.heading")
    expect(file!.compiled).toContain('h("ui-text", () => this.heading)')
  })
})

describe("a <for> drawn by another loop's item follows its list", () => {
  beforeAll(registerTestComponentPack)

  /** A wall of shelves whose drawing is `lines`, each on a line of its own. */
  function drawn(...lines: string[]) {
    const contents = [
      'a "film" is a thing:',
      '\tits "title" is text',
      "\tto draw it: <text>{its title}</text>",
      'a "shelf" is a thing:',
      '\tits "films" is a list of films',
      'a "wall" is a view:',
      '\tits "shelves" is a list of shelves',
      "\tto draw it:",
      ...lines.map((line) => `\t\t${line}`)
    ].join("\n")
    const [file] = parseSpellProject([{ path: "/Wall.spell", contents }]).files
    return { code: file!.compiled, errors: file!.errors }
  }

  test("its list is read in a function, as the row's fields arrive", () => {
    const { code, errors } = drawn(
      '<for shelf in its shelves loading="Reading">',
      "\t<for film in its films>",
      "\t\t<text>{its title}</text>",
      "\t</for>",
      "</for>"
    )
    expect(errors).toEqual([])
    expect(code).toContain('core.drawRead(() => shelf.films, (film) => h("ui-text", () => film.title))')
    expect(code).not.toContain("core.drawEach(shelf.films")
  })

  test("so is one under a plain loop", () => {
    const { code, errors } = drawn("<for shelf in its shelves>", "\t<for its films />", "</for>")
    expect(errors).toEqual([])
    expect(code).toContain("core.drawRead(() => shelf.films, (film) => core.drawThing(film))")
  })
})
