/**
 * `yarn engines:bundle`:  build the diagram and chart engines, Mermaid, ELK, Observable Plot, Plotly and d3, ONCE into `engines/` (git-ignored), for the
 * docs pages' bundle and the built editor to load at `/_ui/engines/` (`DiagramEngines`;  epic `repo-split` P32).
 * - Run by `spell bundle ui-engines` (`spell/server`'s `Bundle`), which the page server runs when it starts and its
 *   sources changed;  it then records their hash in `engines/.bundle.json`.
 * - `mermaid.js`, `elk.js`, `plot.js`, `plotly.js` and `d3.js` keep their exports (`preserveEntrySignatures: "strict"`), so a build importing them in
 *   place of the package gets what it imported;  Mermaid's own lazy files go in `chunks/`, its ELK layout importing
 *   `elk.js`:  one ELK a page.
 * - No brotli copies:  the servers compress as they send.
 */
import path from "node:path"
import { build } from "vite-plus"

import { SRV } from "spell/server"
import { Terminal } from "spell/element-tools/Terminal"
import { ENGINE_MODULES, ENGINES_FOLDER } from "spell/ui/tools/DiagramEngines"

const UI_FOLDER = path.resolve(import.meta.dirname, "..")
const output = path.join(UI_FOLDER, ENGINES_FOLDER)

SRV.Bundle.clearOutput(output)
const started = performance.now()
await build({
  configFile: false,
  root: UI_FOLDER,
  publicDir: false,
  logLevel: "warn",
  build: {
    outDir: output,
    emptyOutDir: true,
    sourcemap: false,
    minify: true,
    target: "esnext",
    modulePreload: false,
    reportCompressedSize: false,
    // Mermaid is big on purpose:  it's only fetched when a page draws a diagram
    chunkSizeWarningLimit: 3000,
    rolldownOptions: {
      input: ENGINE_MODULES,
      preserveEntrySignatures: "strict",
      output: { entryFileNames: "[name].js", chunkFileNames: "chunks/[name]-[hash].js" }
    }
  }
})
const seconds = (performance.now() - started) / 1000
for (const line of SRV.Bundle.sizeReport({ name: "engines", folder: output, seconds, entries: ["mermaid.js"] }))
  Terminal.out(line)
