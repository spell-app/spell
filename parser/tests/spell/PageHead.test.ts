import { beforeAll, describe, test, expect } from "vite-plus/test"

import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/**
 * What a site's page says of itself in its head (epic `solid-2-final` Q37), as Spell says it:
 * - `its page title is "..."`:  the browser tab's title
 * - `its page summary is "..."`:  the words a search or a shared link shows
 * - `its page picture is "..."`:  the picture a shared link shows
 * - on a site (every page's), in its body or on its line, and on a page (its own, which may read its things)
 * - in Spanish:  `su título de página es`, `su resumen de página es`, `su imagen de página es`
 * - What the site does with them:  `tests/core/sites.test.ts`.
 */
describe("a page's head, in Spell", () => {
  beforeAll(registerTestComponentPack)

  test("a site says them in its body, and on its line", () => {
    const body = [
      "galaxy guide is a site:",
      '\t- its page title is "Galaxy Guide"',
      '\t- its page summary is "Every film"',
      '\t- its page picture is "galaxy.jpg"'
    ]
    const line = [
      'galaxy guide is a site with page title "Galaxy Guide", page summary "Every film", page picture "galaxy.jpg":'
    ]
    for (const site of [body, line]) {
      const { code, errors } = compiled([...site, '\t- it has a home page at "/"'], "/Galaxy.spell")
      expect(errors).toEqual([])
      for (const getter of HEAD_GETTERS) expect(code).toContain(getter)
    }
  })

  test("a page says its own, read from its things:  `its page title is its film's title`", () => {
    const { code, errors } = compiled(
      [
        "a film is a thing where:",
        "\t- its title is a text",
        "a film page is a page where:",
        "\t- its film is a film",
        "\t- its page title is its film's title",
        '\t- its page summary is "One film"'
      ],
      "/Galaxy.spell"
    )
    expect(errors).toEqual([])
    expect(code).toContain(["  get pageTitle() {", "    return this.film?.title", "  }"].join("\n"))
    expect(code).toContain(["  get pageSummary() {", '    return "One film"', "  }"].join("\n"))
  })

  test("in Spanish:  `su título de página es`, `su resumen de página es`, `su imagen de página es`", () => {
    const page = [
      'una "página de inicio" es una página donde:',
      '\t- su título de página es "Galaxy Guide"',
      '\t- su resumen de página es "Every film"',
      '\t- su imagen de página es "galaxy.jpg"'
    ]
    const { code, errors } = compiled(
      [...page, "galaxia es un sitio:", '\t- tiene una "página de inicio" en "/"'],
      "/Galaxia.es.spell"
    )
    expect(errors).toEqual([])
    for (const getter of HEAD_GETTERS) expect(code).toContain(getter)
  })

  test('in Spanish, on a site\'s line:  `con título de página "..."`', () => {
    const { code, errors } = compiled(
      [
        'una "página de inicio" es una página',
        'galaxia es un sitio con título de página "Galaxy Guide", resumen de página "Every film", imagen de página "galaxy.jpg":',
        '\t- tiene una "página de inicio" en "/"'
      ],
      "/Galaxia.es.spell"
    )
    expect(errors).toEqual([])
    for (const getter of HEAD_GETTERS) expect(code).toContain(getter)
  })
})

////////////////
// ## Helpers
////////////////

/** What the three words compile to, in the site's or page's class. */
const HEAD_GETTERS = [
  ["  get pageTitle() {", '    return "Galaxy Guide"', "  }"].join("\n"),
  ["  get pageSummary() {", '    return "Every film"', "  }"].join("\n"),
  ["  get pagePicture() {", '    return "galaxy.jpg"', "  }"].join("\n")
]

/** `lines` compiled as a file at `path`:  its code, without comments, and its errors. */
function compiled(lines: string[], path: string) {
  const [file] = parseSpellProject([{ path, contents: lines.join("\n") }]).files
  const code = file!.compiled
    .replace(/^ *\/\*! SPELL: DECLARES[^]*?\*\/\n?/gm, "")
    .split("\n")
    .filter((line) => line.trim() && !line.trim().startsWith("//"))
    .join("\n")
  return { code, errors: file!.errors.map((error) => `${(error as { message?: string }).message ?? error}`) }
}
