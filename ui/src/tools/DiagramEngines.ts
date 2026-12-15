import type { Plugin } from "vite-plus"

/****************
 * ### `DiagramEngines`
 * Mermaid, ELK, Observable Plot, Plotly and d3, the diagram and chart engines, built ONCE at a fixed address (epic
 * `repo-split` P32;  Plotly and d3, epic `ui-chart` P5 and P6), which the docs pages' bundle and the built editor both load instead
 * of each carrying its own copy (about 5 MB in the npm install).
 * - The build:  `yarn engines:bundle` (`scripts/engines-bundle.ts`;  `spell bundle ui-engines`, which the page server
 *   runs when it's stale) writes `ENGINES_FOLDER`, git-ignored:  one entry per engine (`mermaid.js`, `elk.js`, `plot.js`, `plotly.js`, `d3.js`), their
 *   exports kept, Mermaid's own lazy files beside them (`chunks/`), Mermaid's ELK layout importing `elk.js`
 * - Served at `ENGINES_ROUTE`:  Spell UI's engine route (`"engineRoutes"` in its folder manifest), so the kit's page
 *   server and the epic server answer it;  the built editor's server mounts the folder too
 *   (`EditorServer.builtServer()`, which repeats the address:  the published `spell` ships no `tools/`)
 * - `external()`:  the Vite plugin that makes a build import them from there, in place of bundling them;  a BUILD only,
 *   so the editor's dev server bundles them as before
 * - Not Spell UI's site bundle, nor its library build (`spell-ui`):  each keeps its own, as neither ships in `spell`
 * - Node only, and strip-safe:  plain node loads it from spell-epic's docs bundle (`spell/ui/tools/DiagramEngines.ts`)
 ****************/
export class DiagramEngines {
  /**
   * The plugin that sends a build's imports of each engine to its file at `ENGINES_ROUTE`, kept as an absolute
   * address:  `import("/_ui/engines/elk.js")`.
   * - Every import of them in Spell UI is the engine's ONE module (`MermaidEngine`'s `mermaid`, `ElkEngine`'s
   *   `elkjs/lib/elk.bundled.js`, `PlotEngine`'s `@observablehq/plot`, `PlotlyEngine`'s `plotly.js-basic-dist-min`, `D3Engine`'s `d3`), so
   *   nothing else of them is bundled.
   */
  static external(): Plugin {
    const addresses = new Map<string, string>(
      Object.entries(ENGINE_MODULES).map(([name, module]) => [module, `${ENGINES_ROUTE}${name}.js`])
    )
    return {
      name: "spell-ui:diagram-engines-external",
      apply: "build",
      enforce: "pre",
      resolveId(source) {
        const address = addresses.get(source)
        return address ? { id: address, external: "absolute" } : undefined
      }
    }
  }
}

/** Where pages load the engines from:  Spell UI's engine route. */
export const ENGINES_ROUTE = "/_ui/engines/"

/** The engines' folder, from Spell UI's folder:  outside `src/`, as it's built, never written. */
export const ENGINES_FOLDER = "engines"

/** Each engine's file name (`<name>.js`), and the module it's built from. */
export const ENGINE_MODULES = {
  mermaid: "mermaid",
  elk: "elkjs/lib/elk.bundled.js",
  plot: "@observablehq/plot",
  plotly: "plotly.js-basic-dist-min",
  d3: "d3"
} as const
