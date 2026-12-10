import * as UIT from "spell/ui/components/components.types"

import { sharedEs } from "./SharedVocabulary.es"
import type { AttributeSpec, ComponentVocabulary, SharedDictionary, StateSpec } from "spell/element/vocabulary.types"

/****************
 * ### `SharedVocabulary`
 * The attributes and states EVERY component has, without its vocabulary declaring them:
 * - `disabled`, `loading`, `visible` and `animation` (epic `spell-element`, P8 and P12);  `error`, failed, with
 *   what went wrong
 * - `link` and `target`, `font`, `tooltip` and `label` (epic `ui-gaps` P3, Owen's request r1):
 *   where a click goes, how its letters look, the browser's tooltip, its accessible name
 * - `shadow`, and `width`, `min-width` and `max-width` (epic `language` P35, I63):
 *   a hard shadow behind its letters, and how wide its box is where it sits
 * - `opacity` (epic `spell-main` T4):  how see-through its box is;  against its own fade, the stronger wins
 * - `height`, `min-height` and `max-height`:  how tall its box is;  OPT-IN, only on a
 *   tag whose vocabulary says `heights: true` (a tree, a table, a segment, a card, a graph, code, JSON, a flyout,
 *   a modal, an embed, markdown), where a height means something
 * - `movable` and `resizable` (epic `mockup` P14, J35):  people drag it to a new place, or its corner to resize it
 *   (`MoveAndResize`, in `spell/element`);  `resizable` names the sizes they drag, `width`, `height` or both
 * - `on-platform` (epic `mockup` T53):  shown only on the devices it names, `phone`, `tablet`, `desktop`
 *   (`spell/util/platform`);  `reset.css` hides it everywhere else
 * - `UIComponent` reads them ("Shared states", "Shown or hidden"):
 *   so `<ui-menu disabled>`, `<ui-table loading>`, `<ui-message visible="false">`
 *   and `<ui-modal animation="fly down">` work, though those vocabularies never name them.
 * - What each means for a family is a key of its `elementSetup` (`disabled`, `loading`, `visible`, `animation`).
 * - `visible` is the platform's `hidden` turned round:  one fact, two names (`DOMElement`, "Shown or hidden").
 * - A vocabulary that declares one of them itself keeps its own spec, and its own meaning:
 *   `<ui-button disabled>` has Fomantic's look.
 *   - The shared spec is added only where the vocabulary has none of that name.
 *   - NOTE: no vocabulary declares its own `visible` or `animation` (since P12), and none may:
 *     that element would lose `visible` / `hidden` as one fact.
 * - The platform's own `hidden` and `inert` need nothing here:  every element has them already.
 * - A translated tag names them in its own language (`<es-boton desactivado>`):
 *   - each language has a small file of them, `SharedVocabulary.<lang>.ts` (`translated()`)
 *   - `Vocabulary.resolve()` reads it for every dictionary of that `lang`
 *   - the dictionary's own names win
 * - Pure data and lookups, no DOM, no element layer:
 *   node reads it with the vocabularies (`yarn site:data` lists them on every tag).
 ****************/
export class SharedVocabulary {
  /**
   * `vocabulary`'s attributes, then each shared one it doesn't declare itself, in `SHARED_ATTRIBUTES` order.
   * - What `ElementDefinition` resolves:  the DOM element observes, converts and reflects these.
   * - The same array for the same vocabulary, every time.
   */
  static attributesFor(vocabulary: ComponentVocabulary): readonly AttributeSpec[] {
    return SharedVocabulary.withShared(vocabulary).attributes
  }

  /** `vocabulary`'s states, then each shared one it doesn't name itself:  for docs and the manifests. */
  static statesFor(vocabulary: ComponentVocabulary): readonly StateSpec[] {
    return SharedVocabulary.withShared(vocabulary).states
  }

  /**
   * Does `vocabulary` take the SHARED attribute `name`?
   * - False when it declares its own of that name, or when `name` isn't a shared attribute.
   */
  static takesShared(vocabulary: ComponentVocabulary, name: string): boolean {
    return SharedVocabulary.withShared(vocabulary).shared.has(name)
  }

  /**
   * The name language `lang` gives the shared attribute `name`, from its `SharedVocabulary.<lang>.ts`:
   * `translated("es", "disabled")` => `"desactivado"`.
   * - `undefined` when the language has no such file, or `name` isn't a shared attribute.
   */
  static translated(lang: string, name: string): string | undefined {
    return SHARED_DICTIONARIES.get(lang)?.attributes[name as keyof SharedDictionary["attributes"]]
  }

  /**
   * The values language `lang` gives the shared attribute `name`, from its `SharedVocabulary.<lang>.ts`:
   * `translatedValues("es", "font")` => `{ bold: "negrita", ... }`.
   * - `undefined` where the language keeps them as they are (`animation`'s Fomantic names).
   */
  static translatedValues(lang: string, name: string): Readonly<Record<string, string>> | undefined {
    return SHARED_DICTIONARIES.get(lang)?.values?.[name as keyof NonNullable<SharedDictionary["values"]>]
  }

  /**
   * The shared attributes' names, which every tag observes unless its vocabulary declares its own:
   * what a root adds to a tag it defines before its family loads (`RootLoader.defineEarly()`).
   * - The heights too, though only some tags take them (`heights`):  a value kept early is only kept.
   */
  static get attributeNames(): readonly string[] {
    return SHARED_ATTRIBUTES.map(({ name }) => name)
  }

  /** Is `name` one of the shared attributes? */
  static isSharedAttribute(name: string): boolean {
    return SHARED_ATTRIBUTES.some((spec) => spec.name === name)
  }

  /**
   * `vocabulary` with the shared attributes and states it lacks, worked out once per vocabulary.
   * - Static:  vocabularies are page-wide data, and so is this cache.
   */
  private static withShared(vocabulary: ComponentVocabulary): WithShared {
    let found = SharedVocabulary.cache.get(vocabulary)
    if (found) return found
    const declared = new Set(vocabulary.attributes.map(({ name }) => name))
    const added = SHARED_ATTRIBUTES.filter(
      ({ name }) => !declared.has(name) && (vocabulary.heights || !HEIGHTS.has(name))
    )
    const stateNames = new Set(vocabulary.states.map(({ name }) => name))
    found = {
      attributes: added.length ? [...vocabulary.attributes, ...added] : vocabulary.attributes,
      states: [...vocabulary.states, ...SHARED_STATES.filter(({ name }) => !stateNames.has(name))],
      shared: new Set(added.map(({ name }) => name))
    }
    SharedVocabulary.cache.set(vocabulary, found)
    return found
  }

  /**
   * `withShared()`'s results, by vocabulary.
   * - Static:  page-wide.
   */
  private static readonly cache = new WeakMap<ComponentVocabulary, WithShared>()
}

/** One vocabulary with the shared attributes and states it lacks (`SharedVocabulary.withShared()`). */
type WithShared = {
  /** its own attributes, then the shared ones it lacks */
  readonly attributes: readonly AttributeSpec[]
  /** its own states, then the shared ones it lacks */
  readonly states: readonly StateSpec[]
  /** names of the shared attributes it takes (doesn't declare itself) */
  readonly shared: ReadonlySet<string>
}

/**
 * The attributes every component takes.
 * - `boolean` kinds:  no class word (a vocabulary's own `disabled` / `loading` brings Fomantic's class).
 * - `visible` and `animation` have no default of their own:  the family's (`elementSetup.visible`, `.animation`).
 */
const SHARED_ATTRIBUTES: readonly AttributeSpec[] = [
  {
    name: "disabled",
    kind: "boolean",
    description:
      "Can't be used:  dimmed, out of the tab order, and everything inside it inert;  `aria-disabled`.  " +
      "Shared by every element;  a family may give it a meaning of its own (`elementSetup.disabled`)."
  },
  {
    name: "loading",
    kind: "boolean",
    description:
      "Busy:  dimmed under a loader, and inert;  `aria-busy`.  " +
      "Shared by every element;  a family may draw its own loader (`elementSetup.loading`)."
  },
  {
    name: "error",
    // its property's own name:  many families have an `error` member of their own (a diagram's, a loader's)
    property: "sharedError",
    kind: "string",
    description:
      'Failed, with what went wrong if it says:  `error="The server didn\'t answer"`.  By default the error look (an ' +
      "outline in the error colour), its words its tooltip, `aria-invalid` on a form control;  a pane (segment, " +
      "segments, card, section, tab, form, popup) shows its error message and a Try again button in place of its " +
      'content, or its `slot="error"`.  Shared by every element;  a family may show it its own way ' +
      "(`elementSetup.error`)."
  },
  {
    name: "visible",
    kind: "boolean",
    description:
      "Shown:  the platform's `hidden`, turned round (`el.visible === !el.hidden`).  " +
      'Writing either one shows or hides the element with its `animation`;  `visible="false"` writes `hidden`.  ' +
      "Neither written:  the family decides (a modal starts hidden, a message shown).  " +
      "Both written in markup and disagreeing:  `hidden` wins."
  },
  {
    name: "animation",
    kind: "enum",
    values: UIT.Animations,
    description:
      "How it shows and hides (Fomantic's names:  `fade up`, `scale`, `fly down` ...);  default its family's, " +
      "else `fade`.  `none` turns motion off for it and everything inside it, as the person's reduced-motion " +
      "setting does;  an element inside can't turn it back on."
  },
  {
    name: "link",
    group: "link",
    kind: "string",
    replaces: ["href"],
    description:
      "Where a click on it goes, as a link's `href`:  `<ui-text link>` is a link in running text.  " +
      "A family that draws its own link (text, button, image ...) draws an `<a>`;  on any other element a click " +
      "goes there, except on a control of its own inside, as a click on a link does:  in a running site it stays " +
      "in the site, and cmd- or ctrl-click opens a new tab.  Its old name was `href`."
  },
  {
    name: "target",
    group: "link",
    kind: "string",
    description: "Where `link` opens:  `_blank` for a new tab, or a window's name;  as a link's `target`."
  },
  {
    name: "font",
    group: "appearance",
    kind: "multiple",
    values: UIT.FontWords,
    description:
      "How its letters look, several words at once:  `bold`, `heavy`, `italic`, `underline`, `strikethrough`, `code`, " +
      '`highlight`, `subscript`, `superscript`, `all-caps`, `title-caps` (`font="bold italic"`);  a family from ' +
      "the theme, `headline`, `subhead`, `serif`, `sans-serif` or `typewriter`;  and a size in pixels, `14`, or with its line height, `10/20` " +
      '(`font="bold serif 10/20"`).  `<ui-text>` draws each face as its HTML element (`<strong>`, `<em>` ...), ' +
      "so screen readers hear it, and takes each word as a bare attribute too (`<ui-text bold serif>`);  every " +
      "other element shows the look alone."
  },
  {
    name: "shadow",
    group: "appearance",
    kind: "enum",
    values: "hues",
    description:
      'A hard shadow behind its letters, down and to the right, in a hue:  `shadow="yellow"`, a sticker\'s look ' +
      "for a logo or a title.  Its size follows the letters (0.06em)."
  },
  {
    name: "opacity",
    group: "appearance",
    kind: "string",
    description:
      'How see-through its box is, 0 (hidden) to 1, or a percentage:  `opacity="0.5"`, `"50%"`.  Anything else does ' +
      "nothing.  With `disabled` or `loading`, or a text's `placeholder`, the stronger fade wins:  the two never " +
      "multiply.  For a stand-in such as None, `<ui-text placeholder>` says what it is."
  },
  {
    name: "width",
    group: "layout",
    kind: "string",
    description:
      'Its box\'s own width where it sits, any CSS length:  `width="10em"`, `"50%"`.  In a row it keeps that width, ' +
      "never squeezed.  A family with a width of its own keeps it:  a container's centres its box, an image's is " +
      "its size in pixels, a column's counts columns."
  },
  {
    name: "min-width",
    group: "layout",
    kind: "string",
    description:
      'The narrowest its box gets, any CSS length:  `min-width="16em"`.  A `fluid` element in a row grows from ' +
      "there into the room left;  the row wraps it onto a line of its own before it gets any narrower."
  },
  {
    name: "max-width",
    group: "layout",
    kind: "string",
    description:
      'The widest its box gets, any CSS length:  `max-width="36em"`, so a bar or a field stops growing on a wide ' +
      "screen.  A family with a `max-width` of its own (`<ui-zoom>`) keeps it."
  },
  {
    name: "height",
    group: "layout",
    kind: "string",
    description:
      'Its box\'s own height, any CSS length:  `height="18em"`, `"50vh"`.  What doesn\'t fit scrolls inside it.  ' +
      "`height=\"fluid\"`:  what's left of its parent's height, shared with its other fluid children, in a column " +
      "of boxes (a stack, a `stretched` grid's column, a fluid segment, a fluid grid's rows, a page " +
      "`filling the window`);  a fluid segment lays its own content in a column, so a fluid child shares out its " +
      "height in turn.  Only on the boxes whose height means something:  a tree, a table, a segment, a card, a " +
      "graph, code, JSON, a flyout, a modal, an embed, markdown;  a stack, a grid and a grid's row."
  },
  {
    name: "min-height",
    group: "layout",
    kind: "string",
    description:
      'The shortest its box gets, any CSS length:  `min-height="8em"`;  a drag (`resizable`) stops there too, and ' +
      'a fluid one (`height="fluid"`) squeezes no further.  ' +
      "On the same boxes as `height`."
  },
  {
    name: "max-height",
    group: "layout",
    kind: "string",
    description:
      'The tallest its box gets, any CSS length:  `max-height="60vh"`;  what doesn\'t fit scrolls inside it, and a ' +
      "drag (`resizable`) stops there too.  On the same boxes as `height`."
  },
  {
    name: "tooltip",
    group: "content",
    kind: "string",
    description: "Its tooltip:  the browser's own, written as the element's `title`."
  },
  {
    name: "label",
    group: "content",
    kind: "string",
    description:
      "Its name for screen readers (`aria-label`), where it has no words of its own.  " +
      "A family whose `label` is something else (a field's, a statistic's) keeps its own."
  },
  {
    name: "movable",
    group: "behaviour",
    kind: "string",
    description:
      "People can drag it to a new place inside its container:  bare or `both`, `horizontally` or `vertically` " +
      "for one way only.  A press on a control of its own inside (a button, a field) stays that control's.  " +
      "With an `id`, where each person put it is remembered."
  },
  {
    name: "resizable",
    group: "behaviour",
    kind: "string",
    description:
      'People can drag its corner to resize it, the sizes it names:  `resizable="width, height"`, `"height"` or ' +
      "`\"width\"`.  Bare, its family's own:  both, but a segment's or a table's height.  Limit it with " +
      "`min-height` and `max-height`, `min-width` and `max-width`.  With an `id`, the size each person gave it is " +
      "remembered.  A family with a `resizable` of its own keeps it (`<ui-split-panel>`).  (`both`, " +
      "`horizontally` and `vertically` still work.)"
  },
  {
    name: "on-platform",
    group: "behaviour",
    kind: "string",
    description:
      'Shown only on these devices, a comma list:  `on-platform="desktop, tablet"` hides it on phones.  ' +
      "`phone`:  a touch screen, small on at least one side (under 600px), either way up;  `tablet`:  a touch " +
      "screen, big both ways;  `desktop`:  a mouse or a trackpad.  Follows a resize or a turn of the device at " +
      "once.  For what a device can't do (a phone has no screen capture), or has no room for."
  }
]

/** The opt-in shared attributes:  only a vocabulary with `heights: true` takes them. */
const HEIGHTS: ReadonlySet<string> = new Set(["height", "min-height", "max-height"])

/** Each language's names for the shared attributes, by `lang`:  one `SharedVocabulary.<lang>.ts` each. */
const SHARED_DICTIONARIES: ReadonlyMap<string, SharedDictionary> = new Map([[sharedEs.lang, sharedEs]])

/** The states `UIComponent` sets on every element, for the shared attributes. */
const SHARED_STATES: readonly StateSpec[] = [
  { name: "disabled", description: "`disabled` is set (or, on a form control, a `<fieldset disabled>` around it)." },
  { name: "loading", description: "`loading` is set." },
  { name: "failed", description: "`error` is set." },
  {
    name: "failed-look",
    description:
      "`error`, and the element shows the shared error look:  an outline in the error colour (`elementSetup.error`)."
  },
  {
    name: "busy",
    description: "`loading`, and the element draws the shared loader:  a spinner over it (`elementSetup.loading`)."
  },
  {
    name: "dimmed",
    description: "Disabled or loading the shared way:  everything inside is inert, and dimmed."
  },
  { name: "hidden", description: 'Hidden (`hidden`, or `visible="false"`), once its animation has run.' },
  { name: "still", description: '`animation="none"`:  no motion here, nor anywhere inside it (`--ui-motion: none`).' },
  {
    name: "hiding",
    description: "Animating out:  `hidden` is already set, and the element stays on screen until it ends."
  },
  {
    name: "pending",
    description:
      "Defined by its `<ui-root>` before its family loaded:  no component yet, its values kept until it arrives."
  },
  { name: "ready", description: "Ready to go:  drawn with its styles (its `ready` promise has resolved)." },
  {
    name: "on-platform",
    description:
      "`on-platform` names some devices;  `on-phone`, `on-tablet` and `on-desktop` say which.  " +
      "On any other device it's hidden."
  }
]
