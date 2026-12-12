import { describe, test, expect } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/**
 * A property's starting value, after any type, with or without its article (epic `back2react` T3):
 * `starting at`, `starting as`, `starting with`, `starting value`, then the value.
 * - `starting with` is also a list's range (`words in x starting with "some"`):  that still reads as before.
 */
describe("a property's starting value", () => {
  test.each([
    ['its "count" is a number starting at 0', "init: () => 0"],
    ['its "name" is text starting with "world"', 'init: () => "world"'],
    ['its "size" is a number starting value 3', "init: () => 3"],
    ['its "label" is required text starting as "x"', 'init: () => "x"'],
    ['its "when" is a required number, starting with 1', "init: () => 1"]
  ])("%s", (line, init) => {
    const { compiled, errors } = compile(['a "card" is a thing', `\t${line}`])
    expect(errors).toEqual([])
    expect(compiled).toContain(init)
  })

  test("in Spanish", () => {
    const { compiled, errors } = compile(
      [
        'una "carta" es una cosa',
        '\tsu "nombre" es texto empezando con "mundo"',
        '\tsu "tamaño" es un número con valor inicial 3',
        '\tsu "etiqueta" es texto obligatorio empezando como "x"'
      ],
      "/test.es.spell"
    )
    expect(errors).toEqual([])
    expect(compiled).toContain('init: () => "mundo"')
    expect(compiled).toContain("init: () => 3")
    expect(compiled).toContain('init: () => "x"')
  })

  test("a list's `starting with` reads as before", () => {
    const { compiled, errors } = compile([
      'a "card" is a thing',
      '\tits "name" is text starting with "some words"',
      '\tto "first words":',
      '\t\treturn words in its name starting with "some"'
    ])
    expect(errors).toEqual([])
    expect(compiled).toContain('init: () => "some words"')
    expect(compiled).toContain("core.rangeStartingAt(")
  })
})

function compile(lines: string[], path = "/test.spell") {
  const [file] = parseSpellProject([{ path, contents: lines.join("\n") }]).files
  return { compiled: file!.compiled, errors: file!.errors }
}
