/**
 * Every name `<ui-root>` uses:  tag, attributes (kind + allowed values), events, slots, parts, states, texts.
 * Schema:  `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - No Fomantic counterpart, so no class grammar:  every attribute is a property (`enum`, `string`, `boolean`),
 *   plus `size` (kind `size`, for the shared value set), which the root applies to its subtree, not to a class.
 * - Design:  `epics/ui-component-creation/ui-component-creation.plan.html`, Overview 3.5 and D51-D68.
 */

import type { E } from "spell/ui/core"
import * as UIT from "spell/ui/components/components.types"

/****************
 * ### `<ui-root>`
 * The top of a page or app:  loads the families its subtree uses on demand, sets icon packs, emoji names,
 * theme and size for what's inside, and hides it until every component in it is ready.
 ****************/
export const rootVocabulary = {
  tag: "ui-root",
  icon: "sitemap",
  topics: ["layout", "containers", "loading", "basic"],
  aka: ["app shell", "app root", "provider", "loader", "lazy loading", "theme provider"],
  noun: "root",
  partOfSpeech: "structure",
  description:
    "A root loads the components inside it on demand, sets their theme and size, and shows them once they're ready.",
  attributes: [
    {
      name: "display",
      group: "appearance",
      kind: "enum",
      values: ["skeleton", "when-ready", "immediately"],
      default: "skeleton",
      description:
        "While components load:  `skeleton` -- a placeholder per component that describes one (else nothing), then " +
        "the content;  `when-ready` -- nothing (space kept) " +
        "until everything is ready;  `immediately` -- draw as things arrive."
    },
    {
      name: "loading",
      group: "states",
      kind: "string",
      description:
        "A loader with this message while components load (bare `loading`:  the default text).  Not with `immediately`."
    },
    {
      name: "timeout",
      group: "behaviour",
      kind: "string",
      default: "5s",
      description:
        "Longest wait before showing the content anyway:  `5s`, `500ms`, or milliseconds.  A component that didn't " +
        "load fires `ui-error` and shows its native fallback."
    },
    {
      name: "theme",
      group: "appearance",
      kind: "enum",
      values: ["light", "dark"],
      description: "Colour scheme of everything inside."
    },
    {
      name: "size",
      group: "appearance",
      kind: "size",
      description: "Size of everything inside, `mini` ... `massive`."
    },
    {
      name: "stack-with",
      group: "layout",
      kind: "enum",
      values: UIT.StackWithValues,
      description:
        "What stacking layouts inside measure (`stackable`, `doubling` ... on grids, cards, steps, forms, items, " +
        "statistics;  tables' `stack-by`):  `container` -- each element's own width (their default);  `page` -- the " +
        "screen's, as in Fomantic.  Sets the `--ui-stack-with` token;  an element's own `stack-with` wins."
    },
    {
      name: "app",
      group: "behaviour",
      kind: "boolean",
      description:
        "This page is an app, not a document:  it starts with the arrow cursor and no text selection, " +
        "so nothing is left to the browser's guess.  Text meant to be selected opts back in (`ui-selectable`)."
    },
    {
      name: "width",
      group: "layout",
      kind: "string",
      description:
        "Width as a CSS length (`600px`, `40em`, `50%`) or `window` (the viewport's).  With a width or height the root " +
        "is a box that scrolls its own content, in a region named by the host's `aria-label` (name each one when a " +
        "page has several)."
    },
    {
      name: "height",
      group: "layout",
      kind: "string",
      description: "Height as a CSS length or `window` (the viewport's, following a phone's address bar)."
    },
    {
      name: "icons",
      group: "content",
      kind: "string",
      description:
        "Icon packs for everything inside, comma-separated:  built-in ids (`fa7-free`, `fa7-brands`, `fomantic`, `lucide`) or " +
        "`pack.js` URLs, later wins.  Added over the outer root's packs (or the page's)."
    },
    {
      name: "emoji",
      group: "content",
      kind: "enum",
      values: ["cldr", "fomantic"],
      description: "Emoji names for everything inside:  `cldr` (the default) or `fomantic`."
    },
    {
      name: "defaults",
      group: "appearance",
      kind: "json",
      reflect: false,
      description:
        "PROPERTY:  attribute values for the elements inside that don't set them, by tag:  " +
        '`{ "ui-button": { appearance: "pill" }, "ui-segment": { appearance: "raised" } }`.  ' +
        "An element's own attribute, or a property set in code, wins;  a root inside another adds to the outer " +
        "root's, attribute by attribute.  Never what an element shows (`label`, `value`, `text`):  those warn, as " +
        "does a value the attribute doesn't take."
    },
    {
      name: "assets",
      group: "link",
      kind: "string",
      description:
        "Folder the built-in icon packs load from (`<assets>icon-packs/<id>/pack.js`), relative to the page;  " +
        "default:  beside the library."
    },
    {
      name: "fixed",
      group: "layout",
      kind: "boolean",
      description:
        "Fills the viewport and stays there (`position: fixed`):  the page never scrolls, the root does.  A " +
        "full-page app shell.  On iOS the keyboard can cover fields near the bottom."
    },
    {
      name: "pure",
      group: "advanced",
      kind: "boolean",
      description:
        "Leaves the browser's `setAttribute()` alone.  Spell UI's own components keep a function or object a " +
        "framework gives them before they load (`on-ui-changed={f}`, `options={[...]}`) either way:  the root " +
        "defines them up front.  Without `pure`, another library's custom elements keep them too;  with it, they " +
        "get text, as the browser makes it.  Read once, as the page first needs it."
    }
  ],
  events: [
    {
      name: "ui-ready",
      detail:
        "{ failed: { tag: string, reason: 'unknown' | 'failed' | 'timeout', error?: unknown, source?: string }[] }",
      description:
        "Everything inside is ready (or the timeout passed):  the content shows.  `failed` lists what didn't load."
    },
    {
      name: "ui-error",
      detail: "{ tag: string, reason: 'unknown' | 'failed' | 'timeout', error?: unknown, source?: string }",
      cancelable: true,
      description:
        "A tag inside couldn't load:  no such component (`unknown`), its family didn't load (`failed`), or it " +
        "wasn't ready in time (`timeout`);  or a component pack didn't load (`tag` `ui-components`, with its " +
        "`source`).  Cancel it to skip the console warning."
    }
  ],
  slots: [
    {
      name: "",
      description:
        "The page or app:  any markup, with `ui-*` elements anywhere inside, and the tags of the component packs its " +
        "`<ui-components>` name."
    }
  ],
  parts: [
    { name: "loading", description: "The `<ui-loader>` shown with `loading`." },
    { name: "skeleton", description: 'The box of `<ui-placeholder>`s shown with `display="skeleton"`.' },
    {
      name: "scroller",
      description:
        "With `width` / `height` / `fixed`:  the region around the content that scrolls (a tab stop, named by the host's " +
        '`aria-label`, else "Content").'
    }
  ],
  states: [
    { name: "loading", description: "Components inside are still loading." },
    { name: "ready", description: "Everything inside is ready (or the timeout passed)." },
    { name: "light", description: '`theme="light"`.' },
    { name: "dark", description: '`theme="dark"`.' },
    { name: "box", description: "A `width` or `height` is set:  a block box that scrolls its content." },
    { name: "fixed", description: "Pinned to the viewport." },
    { name: "app", description: "`app`:  this page is an app." }
  ],
  texts: [
    { key: "loading", text: "Loading…", description: "The loader's message for a bare `loading`." },
    {
      key: "label",
      text: "Content",
      description: "Name of the scrolling region of a root with a box, when the host has no `aria-label`."
    }
  ]
} as const satisfies E.ComponentVocabulary
