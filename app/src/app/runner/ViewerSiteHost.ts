import type { SiteHost } from "spell/parser/core/core.types"
import { SiteThemes, type ReadThemeFile } from "./SiteThemes"

/****************
 * ### `ViewerSiteHost`
 * A running site's host in a page's `<spell-viewer>` (`SpellAppRunner`), and in VS Code's Run Project panel
 * (`VSCodeRunner`):  its theme, and nothing else of the page's.
 * - The site keeps its address itself, as with no host:  it starts at `/`, and a page going to another changes nothing
 *   outside it.  The page's own URL stays the page's.
 * - Its theme, `galaxy guide is a site with theme "harbor"`, as the editor's Run gives it (`SiteThemes`):  the
 *   project's own, beside its Spell, else one of Spell UI's.
 *   - `readFile`:  how a page with no page server reads the project's own theme file (VS Code's, through the
 *     extension);  none:  fetched from the project's folder.
 * - One per run:  a run that keeps its things keeps its host too, so a restart stays on the page it showed.
 ****************/
export class ViewerSiteHost implements SiteHost {
  /** The address the site last went to:  `/` to start. */
  private here = "/"

  /** `readFile`:  the project's theme files read by the page's own means, not fetched -- see `SiteThemes.tokens()`. */
  constructor(private readonly readFile?: ReadThemeFile) {}

  /** The address to show now:  where the site last went. */
  address(): string {
    return this.here
  }

  /** Go to `address`:  only remembered, for a run that keeps its things;  its `#...` part, a side bar's, isn't. */
  go(address: string): void {
    this.here = address.replace(/#.*$/s, "")
  }

  /** Nothing outside the site changes its address. */
  listen(): void {}

  /** Theme `name`'s look for the site alone (`SiteThemes.tokens()`). */
  themeTokens(name: string, projectFolder?: string): Promise<string> {
    return SiteThemes.tokens(name, projectFolder, this.readFile)
  }
}
