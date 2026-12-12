import { fileURLToPath } from "node:url"

import { SRV } from "spell/server"
// Import directly:  node-safe and import-free, the text `<ui-mermaid-diagram>` itself reads (`LoadableComponent`)
import { InlineText } from "spell/ui/elements/InlineText"
import {
  DEFAULT_MERMAID_THEME,
  MAY_NAME_ICON,
  MermaidLayouts,
  MermaidLooks,
  DrawingSchemes
} from "spell/util/diagram/MermaidThemes"
import type { DrawingPage } from "./DrawingPage.server"
import { DrawnItems } from "./DrawnItems.server"

/****************
 * ### `MermaidOnServer`
 * `<ui-mermaid-diagram>`'s diagrams drawn ahead, on the page server (`SRV.Drawings`, kind `mermaid`):
 * in the ONE headless page the page server draws in (`DrawingPage`, shared with Plotly's charts), which loads Spell
 * UI's own Mermaid drawer:  Mermaid needs a real page to measure its text.
 * - The same drawing the element would make:  the same code, Mermaid's settings from the same tokens.
 *   - asked for by a page:  drawn with that page's own settings (`hints.config`, its colours as it read them) and
 *     its text style (`hints.bodyText`):  Mermaid measures its labels in the page's font
 *   - found in a page as it's served:  with the headless page's colours, in a docs page's text style
 *   - either way its `look` (`MermaidDrawer.lookOf()`) goes with it:  an element shows it only when its own is the
 *     same, so a theme the reader wears that the server's page doesn't, or another font, is drawn in the page
 * - One per light and dark:  Mermaid works its colours out as plain ones.  A diagram whose `scheme` follows the page
 *   is found twice, once each.
 * - Never one with icons (`fa:fa-car`):  they're the page's own packs.
 * - COLD START:  the first drawing starts the headless page, a few seconds (`DrawingPage`);  the page draws for
 *   itself meanwhile.
 * - Node only:  the page server loads it through Spell UI's route module (`drawingRoutes.server.ts`).
 ****************/
export class MermaidOnServer implements SRV.Drawer {
  readonly kind = MERMAID_KIND
  readonly name = "mermaid"

  /**
   * Mermaid's version, the drawer's code and the headless page's (the site bundle's last build):  a change to any
   * draws everything again.
   */
  get version(): string {
    return this.codeVersion() + this.page.version
  }

  /** `version`'s hash of the files, read again only when one changes (`SRV.codeVersion()`). */
  private readonly codeVersion = SRV.codeVersion([
    fileURLToPath(new URL("../components/ui-mermaid-diagram/MermaidDrawer.ts", import.meta.url)),
    fileURLToPath(new URL("../components/ui-mermaid-diagram/MermaidEngine.ts", import.meta.url)),
    fileURLToPath(new URL("../../../src/util/diagram/MermaidThemes.ts", import.meta.url)),
    fileURLToPath(import.meta.url),
    fileURLToPath(import.meta.resolve("mermaid/package.json"))
  ])

  /** The headless page it draws in. */
  private readonly page: DrawingPage

  constructor({ page }: { page: DrawingPage }) {
    this.page = page
  }

  /**
   * The `<ui-mermaid-diagram>`s in `page` with text of their own and no icons, each in light and dark
   * (or in its `scheme`), with the settings the element draws with (`UIMermaidDiagram.drawSettings`).
   */
  find(page: string): SRV.DrawingItem[] {
    return DrawnItems.elementsIn(page, TAG).flatMap((element) => {
      if (element.hasAttribute("source")) return []
      const text = InlineText.of(element)
      if (!text.trim() || MAY_NAME_ICON.test(text)) return []
      const scheme = DrawnItems.oneOf(element, "scheme", DrawingSchemes)
      const seed = Number(element.getAttribute("seed") ?? DEFAULT_SEED)
      const base = {
        theme: element.getAttribute("theme") ?? DEFAULT_MERMAID_THEME,
        look: DrawnItems.oneOf(element, "look", MermaidLooks) ?? DEFAULT_LOOK,
        layout: DrawnItems.oneOf(element, "layout", MermaidLayouts) ?? DEFAULT_LAYOUT,
        seed: Number.isFinite(seed) ? seed : DEFAULT_SEED
      }
      const schemes = scheme === "light" || scheme === "dark" ? [scheme] : (["light", "dark"] as const)
      return schemes.map((each) => ({ kind: MERMAID_KIND, settings: { ...base, scheme: each }, text }))
    })
  }

  /** The diagram, drawn in the headless page;  throws when Mermaid can't read it (`SRV.Drawings` logs it). */
  async draw(item: SRV.DrawingItem): Promise<SRV.Drawing | undefined> {
    const drawn = await this.page.run(
      "mermaid",
      item.text,
      item.settings,
      item.hints?.config as Record<string, unknown> | undefined,
      item.hints?.bodyText as Record<string, string> | undefined
    )
    return { markup: drawn.svg, data: { diagramType: drawn.diagramType, look: drawn.look } }
  }

  /** Close the headless page.  NEVER throws. */
  async stop(): Promise<void> {
    await this.page.stop()
  }
}

/** The kind of drawing `<ui-mermaid-diagram>` asks for. */
export const MERMAID_KIND = "mermaid"

/** The tag it finds. */
const TAG = "ui-mermaid-diagram"

/** The element's `look` when it says none. */
const DEFAULT_LOOK = "classic"

/** The element's `layout` when it says none. */
const DEFAULT_LAYOUT = "auto"

/** The element's `seed` when it says none. */
const DEFAULT_SEED = 1
