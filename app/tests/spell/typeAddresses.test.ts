/**
 * Every place Spell's own example, library, test and guide projects declare compiles to the SAME place, before and
 * after their API files moved each type's address into the type's own block (epic `data` P67):
 * `it is loaded from "/posts"` in the type, in place of the server's `posts live at "/posts"`.
 * - The snapshot beside it was written from the files as they were, the long list in the server's block:
 *   every `core.place()` each project compiles to, and each saved type's `savedIn`, as plain data, keys in order
 *   (`PlaceForm.placesIn()`, what `--form-only` checks too).
 * - So a file moved by `spell place update --form-only`, or by hand, that changes what its place does, fails here.
 */
import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

import { describe, expect, test } from "vite-plus/test"

import { PlaceForm } from "spell/parser/spell/ingest/PlaceForm"
import { builtFixture, fixtureFolder, fixtureProjectNames } from "spell/app/spaces/test"

/** A line saying where a place keeps something, in any of its forms, old or new. */
const ADDRESS_LINES =
  /live at|lives at|are found at|is at "|loaded from|viven en|vive en|se encuentran en|está en "|se carga/

/** Every test project with an API file (`.api.spell`, `.api.es.spell`), or a place's address lines in another file. */
const PROJECTS = fixtureProjectNames().filter((name) => {
  const folder = fixtureFolder(name)
  return readdirSync(folder).some(
    (file) =>
      /\.api(\.[a-z]{2})?\.spell$/.test(file) ||
      (file.endsWith(".spell") && ADDRESS_LINES.test(readFileSync(resolve(folder, file), "utf8")))
  )
})

describe("each project's places, as they compiled before the move (epic `data` P67)", () => {
  test.each(PROJECTS)("%s", async (name) => {
    const snapshot = resolve(import.meta.dirname, "__typeAddresses__", `${name.replaceAll("/", "__")}.places.txt`)
    await expect(PlaceForm.placesIn(builtFixture(name)).join("\n\n")).toMatchFileSnapshot(snapshot)
  })
})
