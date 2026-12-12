/**
 * A REACT PROFILE:  every choice the React writer (`ReactWriter`) makes that belongs to the app it writes for,
 * e.g. where a page's file goes, which of the app's components draws a Spell UI tag, how a place's reads reach its server.
 * - The app's profile lives in the app's own folder, outside Spell, and is checked against this type:
 *   `export default defineReactProfile({ ... })`.
 * - Spell's own example:  `SampleReactProfile`, beside this file.
 * - A LEAF:  imports nothing, so a profile in another repo type-checks with this file alone.
 * - TODO: P4 finishes it -- the shape is the design sketch's;  the writer core reads `app` and `helpers` so far.
 */

/** Where an import comes from, and what it's called there. */
export type ImportRef = {
  /** The module, as the app imports it:  `@/components/ui/button`. */
  from: string
  /** Its name there, when it isn't the name used here. */
  name?: string
  /** It's the module's default export. */
  default?: boolean
}

/** A Spell view or Spell UI tag drawn as one of the app's components. */
export type ComponentMap = ImportRef & {
  /** The component's name:  `Button`. */
  component: string
  /** Spell attribute or child name => the component's prop. */
  props?: Record<string, string>
  /** A Spell attribute's values => the component's:  a button's `color="primary"` => `variant="default"`. */
  values?: Record<string, Record<string, string>>
  /** Slots (`in="actions"`) => props that take nodes. */
  slots?: Record<string, string>
}

/** A Spell UI tag the app has no component for:  Spell UI's own element, through a generated wrapper. */
export type ElementMap = {
  /** The element's tag:  `ui-tree`. */
  element: `ui-${string}`
  /** The wrapper's module:  `@/components/spell-ui/UiTree`. */
  wrapper?: string
}

/**
 * How a place's reads land in the app.
 * - `base`:  the same paths, under this prefix of the app's server
 * - `paths`:  path by path
 * - `file`:  rows shipped with the page as a JSON import
 */
export type PlaceMap =
  | { base: string }
  | { paths: Record<string, string | { use: string; from: string } | { route: string }> }
  | { file: string }

/** One of the app's own helpers, used for a value helper of Spell's:  see `ReactProfile.helpers`. */
export type HelperMap = ImportRef & {
  /** The helper's name:  `formatDate`. */
  use: string
}

/** The app's layout and conventions:  see `ReactProfile.app`. */
export type ReactAppProfile = {
  /** The app's source folder, relative to the checkout the export runs against:  `src`. */
  src: string
  /** The app's import aliases, by prefix:  `{ "@/": "" }` is `@/lib/utils` for `src/lib/utils`. */
  aliases: Record<string, string>
  /**
   * Where a page goes, and how it's exported.
   * - `file`:  under `src`;  `{feature}` is the feature's folder, `{Page}` the page's name:
   *   `features/{feature}/pages/{Page}.tsx`
   */
  page: { file: string; export: "default function" | "named function" }
  /** Where a view's component goes:  `features/{feature}/components/{View}.tsx`. */
  component: { file: string }
  /**
   * Where a feature's data code goes:
   * - `file`:  its endpoints and their hooks
   * - `types`:  the types of what its places send
   * - `lib`:  the derived values of one type, `{name}` the type's:  `features/{feature}/lib/{name}.ts`
   */
  api: { file: string; types: string; lib: string }
  /** A page's test, and how it runs. */
  test: { file: string; environment: "jsdom" | "happy-dom"; mockHooksFrom: "feature api" | "shared api" }
  /** The box a page's drawing sits in.  TODO: P4 finishes it */
  pageRoot?: { className: string; attributes?: Record<string, string> }
  /** How its code is formatted. */
  format: { quotes: "double" | "single"; semicolons: boolean; width: number }
}

/** How a project's places are read:  see `ReactProfile.data`.  TODO: P4 finishes it */
export type ReactDataProfile = {
  /** How reads are written:  the only one so far, RTK Query's. */
  adapter: "rtk-query"
  /** The app's one API object, which each feature adds its endpoints to. */
  api: { object: string; from: string }
  /** Files whose endpoints are reused when a read's method and path match. */
  reuse?: string[]
  /** Each place, by its project and name (`@spell/examples/PublicServers#jsonplaceholder`). */
  places: Record<string, PlaceMap>
  /** Pause polling while the tab is hidden. */
  pauseHiddenPolling: boolean
}

/** The app's shared files a new page touches:  printed as a patch, never written.  TODO: P4 finishes it */
export type ReactShellProfile = {
  routes: { file: string; object: string }
  router: { file: string }
  nav: { file: string }
  breadcrumbs: { file: string }
}

/** How drawing looks in the app:  layout words to its classes.  TODO: P4 finishes it */
export type ReactLayoutProfile = {
  spacing: Record<string, string>
  text: Record<string, string>
  headers: Record<string, { tag: "h1" | "h2" | "h3" | "h4"; className: string }>
}

/** Everything the React writer is told about the app it writes for. */
export type ReactProfile = {
  /** The app's layout and conventions. */
  app: ReactAppProfile
  /** How its places are read. */
  data: ReactDataProfile
  /** Its shared files a new page touches. */
  shell: ReactShellProfile
  /** Spell views the app already has a component for, by the view's Spell name:  `"page head"`. */
  views: Record<string, ComponentMap>
  /** Spell UI tags, by tag:  the app's component first, else Spell UI's element through its wrapper. */
  ui: Record<string, ComponentMap | ElementMap>
  /** Spell's icon names to the app's icon components:  `close` => `X`. */
  icons: Record<string, string>
  /** How drawing looks. */
  layout: ReactLayoutProfile
  /**
   * The app's own helpers, for Spell's value helpers it has one for.
   * - Keyed by the core helper's name (`dateAs`), or by the Spell words that say it (`"as a date and time"`):
   *   see `ReactValues.HELPER_WORDS`.
   * - Called with the core helper's values, in order:  `formatDate(post.created)`.
   */
  helpers: Record<string, HelperMap>
}

/** `profile`, checked against `ReactProfile`:  a profile file's default export. */
export function defineReactProfile(profile: ReactProfile): ReactProfile {
  return profile
}
