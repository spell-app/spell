import { DocsFamilies } from "spell/ui/docs-components/DocsFamilies"

/**
 * Spell UI's docs elements, for a notebook's page (epic `elemental-spell` P18):
 * - `<ui-docs-api tag="ui-avatar" only="attributes">`, in a notebook's `<html>` blocks:  a component's API tables,
 *   as its page draws them
 * - `<ui-toc>`:  the page's "On this page", the docs site's own
 * - `<ui-docs-index>`:  a site's index page, in the Spell UI site's Components page
 * - Loaded once, when a notebook's page first draws:  a lazy chunk, never in the editor's own bundle.
 *   - The page's `<ui-root>` may load any `<ui-docs-*>` family on sight too (`DocsFamilies.add()`):
 *     without it, it warned of a tag it had no family for.
 * - Its data is Spell UI's docs site's, `components.json5` (`SiteData`), through the page server:
 *   the editor's dev server passes `/components/` on to it, as it does `/api/` (`app/vite.config.ts`).
 *   - A static build has no page server:  the tables show their error, and the rest of the page draws.
 * - Plain TypeScript:  `<NotebookPage>` calls it, and knows nothing else of the docs elements.
 */
export class NotebookDocs {
  /** Where `<ui-docs-api>` reads its data:  Spell UI's docs site, on the page server. */
  static readonly dataUrl = "/components/ui/__data/components.json5"

  /** Whether `onSight()` ran. */
  private static isOnSight = false

  /** The load, once started. */
  private static loading: Promise<void> | undefined

  /**
   * Define `<ui-toc>`, `<ui-docs-index>` and `<ui-docs-api>`, the latter two's data pointed at Spell UI's docs site, once.
   * - NEVER throws:  a failed load is logged, and a notebook drawing one shows the bare tag.
   */
  static load(): Promise<void> {
    NotebookDocs.onSight()
    NotebookDocs.loading ??= (async () => {
      const [{ SiteData }] = await Promise.all([
        import("spell/ui/docs-components/SiteData"),
        import("spell/ui/docs-components/ui-docs-api"),
        import("spell/ui/docs-components/ui-docs-index"),
        import("spell/ui/components/ui-toc")
      ])
      SiteData.url ??= NotebookDocs.dataUrl
    })().catch((error) => console.error("NotebookDocs.load():  couldn't load Spell UI's docs elements", error))
    return NotebookDocs.loading
  }

  /**
   * Let the page load each docs element only once one is drawn, its data pointed at Spell UI's docs site:
   * for a running program, which may draw them (the Spell UI site's API tables, its search;  epic `solid-2-final` I74).
   * - The editor's page and Preview's page call it as they load;  a built `<spell-viewer>` does it in its shared Solid file.
   * - Nothing loads until a `<ui-docs-*>` tag is on the page:  a program drawing none pays nothing.
   * - NEVER throws.
   */
  static onSight(): void {
    if (NotebookDocs.isOnSight) return
    NotebookDocs.isOnSight = true
    DocsFamilies.add()
    import("spell/ui/docs-components/SiteData")
      .then(({ SiteData }) => (SiteData.url ??= NotebookDocs.dataUrl))
      .catch((error) => console.error("NotebookDocs.onSight():  couldn't point the docs elements at their data", error))
  }
}
