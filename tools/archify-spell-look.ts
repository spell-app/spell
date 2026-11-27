/**
 * Turns an Archify picture into the SPELL LOOK, for a guide (epic `docs` P3, the Archify trial):
 * the picture drawn inline in the page, its colours and font set by the page's own sheet.
 * - Archify's own "switchable" bake:  its colours stay `var(--...)`, and no font is built in
 * - its style scoped to this one picture (`@scope`, its `svg` rules on `:scope`), so it never reaches the page's
 *   other pictures
 * - its ids start with the picture's name, so two pictures on one page never share a marker
 * - no width or height:  it fills its column;  its background follows `--bg`
 * - the colours themselves:  `spell-doc.css`, "An Archify picture in the Spell look"
 *
 * NOTE:  Archify isn't part of the kit during the trial:  it's run by hand from `~/.spell/tools/archify`
 * (`$ARCHIFY_HOME` names another copy), and this script only calls its bake.
 *
 * Usage, from the kit's root:
 *   node tools/archify-spell-look.ts <archify page.html> <out.svg> <diagram type> <name>
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const [input, output, diagramType, name] = process.argv.slice(2)
if (!input || !output || !diagramType || !name) {
  console.error("Usage:  node tools/archify-spell-look.ts <archify page.html> <out.svg> <diagram type> <name>")
  process.exit(1)
}
const archify = process.env.ARCHIFY_HOME ?? path.join(os.homedir(), ".spell/tools/archify")
const bake = await import(path.join(archify, "renderers/shared/svg-bake.mjs"))

let svg: string = bake.bakeSvg(bake.extractCanonicalSvg(fs.readFileSync(input, "utf8")), {
  theme: "light",
  preset: "classic",
  diagramType,
  switchable: true
})
svg = svg.replace(/^<\?xml[^>]*>\s*/, "")

////////////////
// ## The style:  no font of its own, scoped to this picture
////////////////

svg = svg.replace(/<style><!\[CDATA\[([\s\S]*?)\]\]><\/style>/, (_match: string, css: string) => {
  const scoped = css
    .split("\n")
    .filter((line) => !/^svg \{ font-family:/.test(line))
    // inside @scope a bare `svg` would mean an svg INSIDE the picture:  the picture's own root is `:scope`
    .map((line) => {
      const brace = line.indexOf("{")
      if (brace < 0) return line
      return line.slice(0, brace).replace(/(^|[\s,(])svg(?=[\s[.:>,)]|$)/g, "$1:scope") + line.slice(brace)
    })
    .join("\n")
  return `<style>@scope (svg.archify-picture.${name}) {\n${scoped}\n}</style>`
})

////////////////
// ## Ids:  `<name>--<id>`, and every reference to one
////////////////

for (const [, id] of svg.matchAll(/ id="([^"]+)"/g)) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  svg = svg
    .replace(new RegExp(` id="${escaped}"`, "g"), ` id="${name}--${id}"`)
    .replace(new RegExp(`url\\(#${escaped}\\)`, "g"), `url(#${name}--${id})`)
    .replace(new RegExp(`href="#${escaped}"`, "g"), `href="#${name}--${id}"`)
    .replace(new RegExp(`(aria-(?:labelledby|describedby)="[^"]*?)\\b${escaped}\\b`, "g"), `$1${name}--${id}`)
}

////////////////
// ## The root:  our class, no fixed size, the background from the page
////////////////

svg = svg.replace(
  /<svg ([^>]*)>/,
  (_match: string, attributes: string) =>
    `<svg class="archify-picture ${name}" ${attributes.replace(/ (width|height)="[^"]*"/g, "")}>`
)
svg = svg.replace(/(<rect class="archify-bake-background"[^>]*?) fill="[^"]*"/, '$1 style="fill: var(--bg)"')

fs.writeFileSync(output, svg)
console.log(`${output}:  ${Buffer.byteLength(svg)} bytes`)
