import { describe, expect, it } from "vite-plus/test"

import { ComponentTokens } from "spell/ui/styles/ComponentTokens"

/**
 * The component-token rule (`notes/theming.md`, "Component tokens"):
 * a component sheet NEVER declares a public `--ui-<tag>-*` token, of its own family or any other.
 * - It reads each through a private alias, declared where the public one used to be:
 *   `--_ui-button-radius: var(--ui-button-radius, var(--ui-radius))`.
 * - So a value set on `:root`, an ancestor, the host, `::part()` or in the app stylesheet reaches the box.
 * - Why a test:  one declaration of the public name on an inner box silently blocks every value set from outside
 *   (the bug this rule fixes);  nothing else would notice.
 * - Reads are fine.
 * - Foundation / remap names are not component tokens:  `--ui-color`, `--ui-scale`, `--ui-inverted`, `--ui-size-*`.
 */

/** Every component sheet, by path. */
const SHEETS = import.meta.glob<string>("/src/components/*/*.css", { query: "?raw", import: "default", eager: true })

/** Every English vocabulary (the tags), by path. */
const VOCABULARIES = import.meta.glob<string>("/src/components/*/*.en.ts", {
  query: "?raw",
  import: "default",
  eager: true
})

/** The foundation sheets, whose `--ui-*` names are never component tokens. */
const FOUNDATION = import.meta.glob<string>("/src/styles/*.css", { query: "?raw", import: "default", eager: true })

/**
 * Public tokens a sheet MAY declare, by sheet, each with why.
 * - Only for an owner that deliberately themes a NESTED component of another family, exactly as the page would:
 *   it overrides a value the page set above the owner, which is the point.
 * - A stale entry fails.
 */
const EXCEPTIONS: Record<string, Record<string, string>> = {
  "ui-search/UISearch.css": {
    "--ui-input-radius": "the search prompt is Fomantic's round input:  it sets the nested input's radius"
  },
  "ui-example/UIExample.css": {
    "--ui-header-margin-top": "its heading shares a row with the code button:  the nested header's own margins go",
    "--ui-header-margin-bottom": "its heading shares a row with the code button:  the nested header's own margins go",
    "--ui-segment-radius": "a box shown in the frame rounds less than the frame's ring:  its corner, less the padding",
    "--ui-card-radius": "a box shown in the frame rounds less than the frame's ring:  its corner, less the padding",
    "--ui-message-radius": "a box shown in the frame rounds less than the frame's ring:  its corner, less the padding",
    "--ui-code-border": "the code pane's `<ui-code>` sits on the frame's own card:  no border of its own",
    "--ui-code-background": "the code pane's `<ui-code>` sits on the frame's own card:  no fill of its own",
    "--ui-code-padding": "the code pane's `<ui-code>`:  room on the right for its copy icon",
    "--ui-example-tool-size":
      "the `tools` row hands the code button's look down to the page's buttons slotted in it, for them to read",
    "--ui-example-tool-radius":
      "the `tools` row hands the code button's look down to the page's buttons slotted in it, for them to read",
    "--ui-example-tool-background":
      "the `tools` row hands the code button's look down to the page's buttons slotted in it, for them to read"
  },
  "ui-toc/UIToc.css": {
    "--ui-header-margin-top": "its heading shares the head row with the toggle:  the nested header's own margins go",
    "--ui-header-margin-bottom": "its heading shares the head row with the toggle:  the nested header's own margins go",
    "--ui-menu-margin": "its menus of links stack flush, a section's entries under its title"
  },
  "ui-page-layout/UIPageLayout.css": {
    "--ui-menu-header-bar-background":
      "the menu beside the drawer's top has no fill of its own, on the body's, the drawer's:  one surface (epic `mockup` I25, `editor` I219)",
    "--ui-menu-header-bar-filter":
      "the menu beside the drawer's top has no blur of its own:  over a see-through fill it read lighter than the drawer (epic `editor` I219)",
    "--ui-menu-header-bar-shadow":
      "the menu's own hairline gives way to the layout's soft shadow, drawn by the menu's box or the page side's (epic `mockup` I36)",
    "--ui-button-padding-block":
      "its own menu button 32px tall, on the 4px grid, so the page starts 40px down as under a menu (I36)",
    "--ui-button-line-height": "its own menu button 32px tall, on the 4px grid, so the page starts 40px down (I36)",
    "--ui-toc-head-background":
      "a table of contents in a floating side bar is headed as the editor's panels are:  it sets the nested toc's head (epic `mockup` T55)",
    "--ui-toc-head-padding": "the same",
    "--ui-toc-head-height": "the same",
    "--ui-toc-head-gap": "the same",
    "--ui-toc-head-position": "the same:  the head stuck at the card's top as it scrolls",
    "--ui-toc-padding": "the same:  the links on the card's own fill, 12px in from its edges"
  },
  "ui-app-menu/UIAppMenu.css": {
    "--ui-button-padding-block":
      "a button in the bar 32px tall, 4px above and below, whatever the theme's button padding (epic `mockup` I36)",
    "--ui-button-tertiary-padding":
      "a button in the bar 32px tall, 4px above and below, whatever the theme's button padding (epic `mockup` I36)"
  },
  "ui-zoom/UIZoom.css": {
    "--ui-modal-dimmer-background":
      "a zoom's backdrop is dark whatever the page's theme (its own `--ui-zoom-backdrop`):  it sets its modal's dimmer"
  },
  "ui-property-editor/UIPropertyEditor.css": {
    "--ui-button-padding-block": "a compact editor's buttons, as its inputs:  it sets no control height for them",
    "--ui-input-padding-block": "a compact editor's inputs are tight, about 24px tall, as an inspector's",
    "--ui-input-padding-inline": "a compact editor's inputs are tight, about 24px tall, as an inspector's",
    "--ui-select-padding-block": "a compact editor's selects are tight, as its inputs",
    "--ui-select-padding-inline": "a compact editor's selects are tight, as its inputs",
    "--ui-dropdown-padding-block": "a compact editor's dropdowns (pills) are tight, as its inputs",
    "--ui-dropdown-padding-inline": "a compact editor's dropdowns (pills) are tight, as its inputs",
    "--ui-menu-segmented-item-padding": "a compact editor's segmented rows (icons) fit half a row",
    "--ui-select-picker-max-height":
      "a compact editor's select shows every choice, up to the window's room (epic `editor` I198)",
    "--ui-select-item-divider-color":
      "a compact editor's select menus draw no line between choices (epic `editor` I198)"
  },
  "ui-property-editor/UIProperty.css": {
    "--ui-checkbox-label-distance":
      "a compact editor's yes or no:  its label is the field's, beside the box, not the box's own",
    "--ui-checkbox-toggle-width":
      "a compact editor's yes or no is a toggle a size smaller, for its density (epic `editor` I177)",
    "--ui-checkbox-toggle-handle":
      "a compact editor's yes or no is a toggle a size smaller, for its density (epic `editor` I177)",
    "--ui-checkbox-focus-width":
      "the smaller toggle's keyboard ring a size thinner, as heavy as the selects' (epic `editor` I199)"
  },
  "ui-theme-editor/UIThemeEditor.css": {
    "--ui-button-margin-inline": "its rows of buttons (actions, the sample app) space them by their gap",
    "--ui-button-radius": "the bar's icon toggles are pills, as the bar's segmented menus",
    "--ui-button-background": "the bar's icon toggles are plain icons, filled only while pressed",
    "--ui-section-margin": "its side column's sections sit in a column spaced by its gap",
    "--ui-section-content-padding": "the token tree's groups and branches meet edge to edge:  no inner padding",
    "--ui-menu-margin": "the bar's menus sit side by side on one line:  no block margin between them",
    "--ui-icon-width": "the page heads', the halves' and the legend's icons take their glyph's own width",
    "--ui-code-font-size": "its theme file is a long listing:  smaller code than a page's",
    "--ui-code-line-height": "and tighter lines, with the smaller code",
    "--ui-card-margin-block": "the sample app's parts are spaced by its gap",
    "--ui-progress-margin": "the same",
    "--ui-message-margin": "the same",
    "--ui-message-icon-size": "the sample's message is one short line:  its icon sized to the text, not to a paragraph"
  },
  "ui-theme-editor/UIThemeToken.css": {
    "--ui-icon-width": "the readers' icons take their glyph's own width, in a 22px square"
  },
  "ui-tree/UITree.css": {
    "--ui-icon-width": "a row's icon takes its glyph's own width, close by its label",
    "--ui-icon-distance": "the same"
  },
  "ui-toolbar/UIToolbar.css": {
    "--ui-icon-width": "a header's actions are bare icons:  it sets the nested icons' box",
    "--ui-icon-distance": "the same",
    "--ui-icon-link-opacity": "the same",
    "--ui-button-font-size":
      "a segmented header's right slot sizes its buttons as the header's 13px pills, whatever the theme's font size",
    "--ui-button-padding-block": "the same:  a button as tall as the pills"
  },
  "ui-site-nav/UISiteNav.css": {
    "--ui-button-toggle-background":
      "its by name / by group switch's pressed button wears the page shown's colours, as the old docs nav's did:  " +
      "a choice, not an on / off",
    "--ui-button-toggle-background-hover": "the same",
    "--ui-button-toggle-color": "the same"
  },
  "ui-theme-menu/UIThemeMenu.css": {
    "--ui-button-background":
      "its `compact` theme dropdown is a quiet round icon button:  it themes the dropdown's button box",
    "--ui-button-background-hover": "the same",
    "--ui-button-background-down": "the same",
    "--ui-button-color": "the same",
    "--ui-button-color-hover": "the same",
    "--ui-button-padding-block": "the same",
    "--ui-button-padding-inline": "the same",
    "--ui-button-radius": "the same",
    "--ui-button-box-shadow": "the same",
    "--ui-icon-width": "the Theme bench row's icon sits in the menu's icon column, its glyph a little wider",
    "--ui-icon-distance": "the same:  the row's gap, not the icon's, spaces it from its label"
  }
}

/** The real tags and foundation;  `ComponentTokens.test.ts` (beside the class) tests its methods. */
const TOKENS = new ComponentTokens({ vocabularies: VOCABULARIES, foundation: Object.values(FOUNDATION) })

/** `/src/components/ui-button/UIButton.css` => `ui-button/UIButton.css` */
function short(path: string): string {
  return path.replace("/src/components/", "")
}

describe("ui-*.css component tokens", () => {
  it.each(Object.keys(SHEETS).map(short))("%s never declares a public component token", (path) => {
    const allowed = EXCEPTIONS[path] ?? {}
    const declared = TOKENS.publicDeclarations(SHEETS[`/src/components/${path}`]!)
    const found = declared.filter(({ name }) => !(name in allowed)).map(({ name, line }) => `${name} (line ${line})`)
    expect(found, "declare `--_ui-x: var(--ui-x, <default>)` instead (notes/theming.md)").toEqual([])
    for (const name of Object.keys(allowed))
      expect(
        declared.map((declaration) => declaration.name),
        `stale EXCEPTIONS entry ${name}`
      ).toContain(name)
  })

  it.each(Object.keys(SHEETS).map(short))("%s names every alias after the token it reads", (path) => {
    const css = SHEETS[`/src/components/${path}`]!
    const mismatched = ComponentTokens.declarations(css)
      .filter(({ name, value }) => name.startsWith("--_ui-") && /^var\(\s*--ui-/.test(value))
      .map(({ name, value, line }) => ({ name, read: /^var\(\s*(--ui-[a-z0-9-]+)/.exec(value)![1]!, line }))
      .filter(({ name, read }) => {
        const family = TOKENS.owner(`--${name.slice(3)}`)?.family
        return family && TOKENS.owner(read)?.family === family && read !== `--${name.slice(3)}`
      })
      .map(({ name, read, line }) => `${name} reads ${read} (line ${line})`)
    expect(mismatched).toEqual([])
  })

  it.each(Object.keys(SHEETS).map(short))("%s reads its aliased tokens only through the alias", (path) => {
    const css = ComponentTokens.stripComments(SHEETS[`/src/components/${path}`]!)
    const aliased = ComponentTokens.aliases(css).map(({ name }) => name)
    const bypasses: string[] = []
    for (const name of aliased) {
      const alias = `--_${name.slice(2)}`
      for (const match of css.matchAll(new RegExp(`var\\(\\s*${name}(?![a-z0-9-])`, "g"))) {
        const before = css.slice(0, match.index).replace(/\s+/g, " ")
        if (before.endsWith(`${alias}: `) || before.endsWith(`var(${alias}, `)) continue
        bypasses.push(`${name} at line ${css.slice(0, match.index).split("\n").length}`)
      }
    }
    expect(bypasses, "read `var(--_ui-x)`:  a variation writes the alias, so a bare public read skips it").toEqual([])
  })
})
