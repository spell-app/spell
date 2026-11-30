import { beforeAll, describe, test, expect } from "vite-plus/test"

import { parseSpellProject, registerTestComponentPack, runSpellFiles } from "spell/parser/spell/test"

/**
 * An app's icon on the browser tab (epic `editor` P50), as Spell says it:
 * - `its icon is "rocket"` and `its icon color is "green"` in its body
 * - `with icon "rocket"` on a site's line, an app type's, or a one-off app's
 * - in Spanish:  `su icono es "rocket"`, `su color del icono es "green"`, `con icono "rocket"`
 * - What the host does with them:  `tests/core/tabIcon.test.ts`.
 */
describe("an app's tab icon, in Spell", () => {
  beforeAll(registerTestComponentPack)

  test('`its icon is "rocket"` and `its icon color is "green"`:  the app has them', () => {
    expect(iconOf(["game is an app where:", '\t- its icon is "rocket"', '\t- its icon color is "green"'])).toEqual({
      icon: "rocket",
      iconColor: "green"
    })
  })

  test('`with icon "rocket"` on an app type\'s line', () => {
    expect(iconOf(['a "game" is an app with icon "rocket" and icon color "green"', "the game is a new game"])).toEqual({
      icon: "rocket",
      iconColor: "green"
    })
  })

  test('`with icon "rocket"` on a one-off app\'s line (J377)', () => {
    expect(iconOf(['game is an app with icon "rocket" and icon color "green"'])).toEqual({
      icon: "rocket",
      iconColor: "green"
    })
  })

  test("in Spanish:  `su icono es`, `su color del icono es`", () => {
    const lines = ["juego es una app donde:", '\t- su icono es "rocket"', '\t- su color del icono es "green"']
    expect(iconOf(lines, "/Juego.es.spell", "juego")).toEqual({ icon: "rocket", iconColor: "green" })
  })

  test('in Spanish:  `con icono "rocket"` on an app type\'s line', () => {
    const lines = ['un "juego" es una app con icono "rocket" y color del icono "green"', "el juego es un nuevo juego"]
    expect(iconOf(lines, "/Juego.es.spell", "juego")).toEqual({ icon: "rocket", iconColor: "green" })
  })

  test('in Spanish:  `con icono "rocket"` on a one-off app\'s line (J377)', () => {
    const lines = ['juego es una app con icono "rocket" y color del icono "green"']
    expect(iconOf(lines, "/Juego.es.spell", "juego")).toEqual({ icon: "rocket", iconColor: "green" })
  })

  test("a site has them too, in its body and on its line", () => {
    const body = ["galaxy guide is a site:", '\t- its icon is "rocket"', '\t- its icon color is "green"']
    const line = ['galaxy guide is a site with icon "rocket" and icon color "green":']
    for (const site of [body, line]) {
      const { code, errors } = compiled([...site, '\t- it has a home page at "/"'], "/Galaxy.spell")
      expect(errors).toEqual([])
      expect(code).toContain(SITE_ICON)
    }
  })

  test("a site in Spanish:  `su icono es`, `con icono`", () => {
    const body = ["galaxia es un sitio:", '\t- su icono es "rocket"', '\t- su color del icono es "green"']
    const line = ['galaxia es un sitio con icono "rocket" y color del icono "green":']
    for (const site of [body, line]) {
      const { code, errors } = compiled(
        ['una "página de inicio" es una página', ...site, '\t- tiene una "página de inicio" en "/"'],
        "/Galaxia.es.spell"
      )
      expect(errors).toEqual([])
      expect(code).toContain(SITE_ICON)
    }
  })
})

////////////////
// ## Helpers
////////////////

/** What a site's icon and its colour compile to, in its class. */
const SITE_ICON = [
  "  get icon() {",
  '    return "rocket"',
  "  }",
  "  get iconColor() {",
  '    return "green"',
  "  }"
].join("\n")

/** `lines` compiled and RUN as a file at `path`:  the icon and colour of the app named `name`. */
function iconOf(lines: string[], path = "/Game.spell", name = "game") {
  const app = runSpellFiles([{ path, contents: lines.join("\n") }])(name)[name] as {
    icon?: string
    iconColor?: string
  }
  return { icon: app.icon, iconColor: app.iconColor }
}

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
