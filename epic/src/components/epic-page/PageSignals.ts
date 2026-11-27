import { E } from "spell/element"

/****************
 * ### `PageSignals`
 * The page-wide values its blocks read, per `<epic-page>` DOM element (`EpicPage.signalsOf()`).
 * - Kept by DOM element, not on the component:  a section may connect before the page's component exists
 *   (the pack defines its families in any order), and reads the same values either way.
 * - Reactive members (`@E.state`):  a read right after a write sees it, and Solid follows each one.
 * - Imports only `spell/element`:  `EpicFold` reads it without loading the page's family.
 ****************/
export class PageSignals {
  /** Where top-level titles stick:  below the site header and the page header, px from the viewport top. */
  @E.state accessor top = 0

  /** Bumped when blocks come or go, or a phase's status or title changes:  numbers and the step label follow. */
  @E.state accessor layout = 0

  /**
   * What a link last landed on (an item, a phase, a section):  it shows, whatever hides it, until the reader
   * filters its section again or a link lands elsewhere (`EpicSection.showLinked()`, epic `epic-engine` I191).
   */
  @E.state accessor linked: Element | null = null
}
