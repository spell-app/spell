/**
 * AN OUTPUT PROFILE:  every choice the React writer (`ReactWriter`) makes that belongs to the app it writes for,
 * e.g. where a page's file goes, which of the app's components draws a Spell UI tag, how a place's reads reach its server.
 * - The app's profile lives in the app's own folder, outside Spell, and is checked against this type:
 *   `export default defineOutputProfile({ ... })`.
 * - Spell's own example:  `SampleOutputProfile`, beside this file.
 * - A LEAF:  imports nothing, so a profile in another repo type-checks with this file alone.
 * - Spell's example:  `SampleOutputProfile`;  a real one, kept outside Spell, is the stand-in console's.
 * - Who reads what:
 *   - the writer (`ReactWriter`, `ReactData`):  `app` (paths, aliases, page export), `data`, `views`, `ui`, `icons`,
 *     `layout`, `leftOut`, `helpers`, `names`, `routing`, `spellUi` (`false`:  no Spell UI);  and Spell UI's wrappers (`ReactWrappers`):
 *     `wrappers`, `spellUi`
 *   - the export command:  `app.format` (how its code is formatted), `app.test`, `data.reuse` (which of the app's
 *     files it reads for endpoints to reuse), `shell` (the patch it prints) and `checks` (what it runs afterwards)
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

/**
 * One of the app's components inside a widget made of several (`ComponentMap.holds`):  `TabsList` inside `Tabs`.
 */
export type PartMap = {
  /** The component's name:  `TabsTrigger`;  or an HTML element's, in small letters (`div`), written as it is. */
  component: string
  /** Its module, when it isn't the widget's own (`ComponentMap.from`). */
  from?: string
  /**
   * Written once for each of the widget's children of this Spell tag:  `"tab"`, `"item"`.
   * - Its `props` and `holds` then read that child, not the widget.
   * - A `<for>` round those children is a `.map()` round the part, keyed as a `<for>` is;  an `<if>` a condition.
   */
  each?: string
  /**
   * With `each`:  the widget's Spell attribute that an empty-valued child's words become (`"placeholder"`), the app's
   * part taking no empty value:  an empty value is shown when nothing is chosen, which is what a placeholder is.
   * - Not when the widget has that attribute:  its own is kept, and the child's words are left out, and said.
   */
  emptyAs?: string
  /** Spell attribute => this part's prop, as `ComponentMap.props`.  An attribute goes to the first part naming it. */
  props?: Record<string, string>
  /** A Spell attribute's values => this part's, as `ComponentMap.values`. */
  values?: Record<string, Record<string, string>>
  /** Props written as they are, whatever the design says:  `["asChild"]`, `['className="app-scope"']`. */
  with?: string[]
  /**
   * The widget's value is this part's, as `ComponentMap.bind` says it, where the widget itself has none:  a search
   * box's input, inside a frame holding its icon.
   */
  bind?: ComponentMap["bind"]
  /**
   * It's a button copying the widget's words (`<code copy>{its id}</code>`):  its click hands them, as one value, to
   * the app's helper, `{ use: "copyToClipboard", from: "@/utils/clipboard" }`:
   * `onClick={() => void copyToClipboard(id)}`.
   * - A widget holding more than words and values (an element) can't be copied:  it stops the export.
   */
  copies?: HelperMap
  /** What it holds, in order.  None at all:  written empty, always (`<SelectValue />`). */
  holds?: Held[]
}

/**
 * One thing a component holds (`ComponentMap.holds`):
 * - `"rest"`:  the Spell tag's children that nothing else holds
 * - `"before"`:  the element written just before the Spell tag, which opens it (a popup's button);
 *   it is written here, and not where it was
 * - `"attribute label"`:  that attribute, drawn as content:  its words, or its icon for `icon` (sized as an `<icon>`
 *   saying no size is, `layout.icon`'s `medium`)
 * - `"child content"`:  what is inside the tag's child of that name, `<content>`
 * - `"slot actions"`:  its children that say `in="actions"`
 * - `"icon copy"`:  that icon of the profile's (`icons`), whatever the design says:  a copy button's
 * - a `PartMap`:  another of the app's components, holding things in turn
 */
export type Held =
  | "rest"
  | "before"
  | `attribute ${string}`
  | `child ${string}`
  | `slot ${string}`
  | `icon ${string}`
  | PartMap

/** Children of one tag, as one list prop of the component holding them (`ComponentMap.listProps`). */
export type ListPropMap = {
  /** The prop:  `items`. */
  prop: string
  /**
   * Each attribute's key in a child's object, when it isn't the attribute's own name (`assignee-id`:  `assigneeId`):
   * `{ address: "to" }`.  `children`:  the key what a child holds goes under (`value`);  default `children`.
   */
  props?: Record<string, string>
  /** Its own children that go into a list of its object in turn, as `ComponentMap.listProps`. */
  listProps?: Record<string, ListPropMap>
}

/**
 * A Spell view or Spell UI tag drawn as one of the app's components.
 * - Or as an HTML element, its name in small letters (`code`, `div`):  written as it is, never imported, its `from`
 *   left out.
 */
export type ComponentMap = Omit<ImportRef, "from"> & {
  /** Its module, as the app imports it:  `@/components/ui/button`;  none for an HTML element. */
  from?: string
  /** The component's name:  `Button`;  or an HTML element's, `code`. */
  component: string
  /**
   * Spell attribute or child name => the component's prop.
   * - `icon`:  the icon drawn into that prop (`icon={<Inbox aria-hidden />}`), not before the component's children.
   * - A prop with a dot, `file.sizeBytes`:  a key of an object prop, `file={{ sizeBytes: ... }}`, each attribute naming
   *   one of its keys gathered into it.
   */
  props?: Record<string, string>
  /** A Spell attribute's values => the component's:  a button's `color="primary"` => `variant="default"`. */
  values?: Record<string, Record<string, string>>
  /** Slots (`in="actions"`) => props that take nodes:  a slot drawn takes the place of an attribute naming the same prop. */
  slots?: Record<string, string>
  /**
   * A control's value:  the prop its value goes in, and the handler its change comes back by.
   * - `{ value: "value", onChange: "onChange", parameter: "event", read: "event.target.value" }` for an input
   * - `{ value: "checked", onChange: "onCheckedChange", parameter: "checked", read: "checked === true" }` for a checkbox
   * - Read for a control naming a field (`name="title"`):  of the form's value inside `<form value={...}>`, else of
   *   the page or view drawing it (`<tabs name="tab">`:  `value={tab} onValueChange={setTab}`)
   * - and for one saying its value and its change itself (`value={its value}`, `on-ui-changed={pick the event's
   *   detail's value}`):  `value={value} onValueChange={(value) => handlePick(value)}`
   */
  bind?: { value: string; onChange: string; parameter: string; read: string }
  /** Props written as they are, whatever the design says:  `["asChild"]`, `['className="app-scope"']`. */
  with?: string[]
  /**
   * Spell UI's events, or an element's own (`part-picked`) => the handler prop each becomes, by the event's name:
   * `{ "ui-closed": { prop: "onOpenChange", parameter: "open", when: "!open" } }` writes
   * `onOpenChange={(open) => { if (!open) handleForget() }}`.
   * - `parameter`:  what the handler is handed, and what the event's detail's value is read as
   *   (`on-ui-changed={pick the event's detail's value}`:  `onValueChange={(value) => handlePick(value)}`);
   *   `"detail"`:  the event's whole detail, each of its values read of it (`the event's detail's path`:
   *   `onPick={(detail) => handlePick(detail.path)}`);  `when`:  run the design's steps only then.
   * - A value changing (`ui-changed`) needs none:  that is `bind`.
   */
  events?: Record<string, { prop: string; parameter?: string; when?: string }>
  /**
   * The widget is several components used together:  what this one holds, in order (`Held`).
   * - A part whose held things are all missing from the Spell source isn't written (a dialog with no actions
   *   gets no footer).
   * - A Spell attribute goes to the first component naming it in `props` or `values`, the widget first, then its
   *   parts in order;  a plain HTML one no part names stays on the widget.
   * - Left out:  one component, its children inside it, as ever.
   */
  holds?: Held[]
  /**
   * Globals the component needs that a test's DOM lacks, each with its stand-in:  a page's test drawing it stubs each
   * (`vi.stubGlobal("ResizeObserver", ...)`) before every test.
   * - `{ ResizeObserver: "vi.fn().mockImplementation(() => ({ observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() }))" }`
   */
  testStubs?: Record<string, string>
  /**
   * A widget of PANES, its children side by side or one above another, with a bar between to drag (a split panel):
   * each child drawn in the app's pane, a bar between each two:
   * `{ pane: "ResizablePanel", bar: "ResizableHandle", when: "resizable", orientation: "orientation",
   *    sizes: { columns: { prop: "defaultSize", orientation: "horizontal" }, rows: { ... "vertical" } },
   *    props: { "min-size": "minSize" }, keeps: ["ui-changed"] }`
   * - `pane`, `bar`:  the app's components, from the widget's module;  `when`:  the attribute that asks for bars
   *   (none:  bars always).
   * - `sizes`:  the attribute holding each pane's size, a comma list in order (`*`:  none), as the pane's `prop`, and
   *   the widget's `orientation` prop its value;  a choice between two lists is each pane's choice, a value or a list
   *   (`its sizes or "*,120px"`) the list.
   * - `props`:  the widget's attributes every pane takes.
   * - `keptIn`:  the widget's prop naming where it keeps its sizes:  the value its sizes are kept in, by its name
   *   (`its sizes or "*,120px"`:  `storageKey="sizes"`).
   * - `keeps`:  Spell UI's events the panes handle themselves (a bar let go, their sizes kept):  the design's handler
   *   is left out, and said.
   * - An `<if>` and its `<otherwise>` are one pane;  an `<if>` alone a pane only while it holds.
   */
  panes?: {
    pane: string
    bar?: string
    when?: string
    orientation: string
    sizes: Record<string, { prop: string; orientation: string }>
    props?: Record<string, string>
    keptIn?: string
    keeps?: string[]
  }
  /**
   * For the table entry (`ui.table`, with `table`):  the app's component for a table written out row by row in the
   * design (`<row>`s and `<cell>`s), not a read shown as one:  `{ component: "Table", from: "@/components/ui/table" }`.
   * - Its rows and cells are drawn as `ui` says (`row`, `row[header=]`, a part written for each `cell`).
   * - Left out, such a table stops the export, naming it:  the read's table can't draw it.
   */
  rows?: ComponentMap
  /**
   * Children that go into props, by their tag:  `{ text: "message", button: "actions" }`, looking through one
   * stack the tag holds alone.
   * - A `<text>`:  its words;  any other:  as drawn.
   * - Children it doesn't name stay its children.
   */
  childProps?: Record<string, string>
  /**
   * Children that go into a list prop, as data, by their tag in words:  `{ "fact line": { prop: "items" } }` writes
   * `items={[{ label: "Owner", value: ticket.owner }, ...]}`, for a component that takes its rows as data.
   * - Each child (`ListPropMap`) an object of its attributes and what it holds;  a `<for>` of them, each thing's,
   *   `...(tickets ?? []).map((ticket) => ({ ... }))`.
   * - The views they stand for aren't written:  they are the component's data, not drawn.
   */
  listProps?: Record<string, ListPropMap>
  /**
   * Where the component's `label="..."` goes, when it has no prop for it:
   * - `"wrap"`:  in a `<label>` around it (`layout.label`'s classes)
   * - `"for"`:  in a `<label htmlFor>` beside it, naming it by its `id`, the two in a row (`layout.labelFor`)
   */
  label?: "wrap" | "for"
  /**
   * The component takes no children (an input):  Spell's children of it (an input's action button) are drawn after it,
   * the two in a row (`layout.row`).
   */
  children?: "after"
  /**
   * A table component, for a read drawn `as a table` (`show them in: <table>`):  which prop takes what.
   * - Its columns, each `{ id, header, cell: (row) => ... }`, and its rows;  the rest optional.
   * - `label`:  the prop naming it for a screen reader:  the table's `aria-label`, else its list's name, `Countries`
   * - `shown`:  the prop naming the columns shown to start with:  all of the design's
   */
  table?: {
    columns: string
    rows: string
    rowId?: string
    loading?: string
    error?: string
    empty?: string
    label?: string
    /**
     * The prop naming the columns shown to start with, for a table that hides some until they're picked:
     * every column the design draws, by id, a constant above the component named after what a row is
     * (`TICKET_COLUMN_IDS`).
     */
    shown?: string
    /**
     * The type of one column, when the app has one:  `{ type: "ColumnDef", from: "@/shared/components" }`.
     * - With it, the columns are a memo above the drawing, named after what a row is:
     *   `const ticketColumns = useMemo<ColumnDef<Ticket>[]>(() => [...], [])`, and `columns={ticketColumns}`;
     *   each cell is typed by the list, `(ticket) => ...`.
     * - Left out:  typed out inside `columns={[...]}`, each cell saying its type, as ever.
     */
    columnsType?: ImportRef & { type: string }
    /**
     * A column's id.  `"header"` (the default):  its heading's words, `Opened At`;
     * `"snake"`:  lower case, joined by `_`, `opened_at`.
     */
    ids?: "header" | "snake"
    /**
     * The table lets the person pick its columns itself (its own Columns menu), where the design picks them with one
     * of its functions:  a table whose cells are drawn in a loop over what that function gives
     * (`<for column in picked><cell {its title}>...`) is written with EVERY column, and the table picks.
     * - `use`:  the design's function, by its words, a `...` for each value:  `"the shown columns of ... in ..."`;  its
     *   first value every column, its second the name the picks are kept by.  Called anywhere else, it's written as its
     *   first value:  every column, as the table shows what's picked.
     * - `keptIn`:  the table's prop the name goes in:  `tablePreferenceKey={tableName}`.
     * - `column`:  which of a column's fields is its id, its heading, and whether it starts unticked:
     *   `{ id: "property", header: "title", hidden: "hidden" }` writes `columns.map((column) => ({ id: column.property,
     *   header: column.title, cell: (row) => ... }))`;  the columns not unticked are its `shown` prop's
     *   (`columns.filter((column) => !column.hidden).map((column) => column.property)`).
     * - `keeps`:  Spell UI's events of the table it handles itself (`ui-column-resized`, its widths kept with its
     *   picks):  the design's handler is left out, and said.
     * - Each column's cell as the design draws it, the loop's column its own;  its other attributes (`width`) aren't
     *   written, as a table's cells' never are.
     * - A loop the export can't follow to the function stops it, as ever.
     */
    picks?: {
      use: string
      keptIn: string
      column: { id: string; header: string; hidden?: string }
      keeps?: string[]
    }
  }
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
 * - `paths`:  path by path;  a path whose lists come wrapped another way than the place's (`listsIn`), as
 *   `{ at, listsIn }`:  `{ at: "/search/items", listsIn: "results" }`, or `listsIn: false` for a bare list
 * - `file`:  rows shipped with the page as a JSON import
 * - `keepsNothing`:  its server answers a write as if it saved it, and keeps nothing (JSONPlaceholder):
 *   a write puts its change into the lists already read (RTK Query's `updateQueryData`), never reading them again,
 *   so what was added, changed or removed stays on screen
 */
export type PlaceMap = (
  | { base: string }
  | { paths: Record<string, string | PathMap | { use: string; from: string } | { route: string }> }
  | { file: string }
) & {
  keepsNothing?: boolean
  /**
   * Its lists come wrapped (`{ "results": [...], "count": 37 }`):  the key the things are under, `"results"`.
   * - One of the app's own endpoints reused for a list (`data.reuse`) answers the whole wrapper, so the page reads
   *   the list off it, `ticketsPage?.results`;  an endpoint the export writes itself answers the list
   *   (`transformResponse`).
   */
  listsIn?: string
}

/**
 * One path of a place (`PlaceMap.paths`), where its lists come another way than the place's others:
 * - `at`:  where it is on the app's server;  or another site's whole address (`https://status.example.com/api/status`),
 *   read by the browser itself, with none of the app's headers (its sign-in):  a list read only, so far, the site
 *   letting the app's address read it (CORS)
 * - `listsIn`:  the key its lists come wrapped under (`"results"`), or `false` for a bare list;  left out, the place's
 */
export type PathMap = { at: string; listsIn?: string | false }

/** One of the app's own helpers, used for a value helper of Spell's:  see `OutputProfile.helpers`. */
export type HelperMap = ImportRef & {
  /** The helper's name:  `formatDate`. */
  use: string
}

/** The app's layout and conventions:  see `OutputProfile.app`. */
export type OutputAppProfile = {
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
  /**
   * A page's test, and how it runs.
   * - `file`:  under `src`, as `page.file`
   * - `environment`:  the DOM the test runs in;  `saysEnvironment`:  the test says so itself, on its first line
   * - `mockHooksFrom`:  whether the test mocks the feature's own `api.ts` hooks, or the app's shared API's
   */
  test: {
    file: string
    environment: "jsdom" | "happy-dom"
    mockHooksFrom: "feature api" | "shared api"
    /**
     * Each test says its DOM itself, on its first line (`// @vitest-environment jsdom`):  for an app whose Vitest
     * settings name none, as its own tests do.  Default:  no line.
     */
    saysEnvironment?: boolean
  }
  /**
   * How its code is formatted:  quote marks, a `;` at each line's end, the line width,
   * and a comma after a list's last item when it spans lines (`"all"`;  default `"none"`).
   */
  format: { quotes: "double" | "single"; semicolons: boolean; width: number; trailingComma?: "all" | "es5" | "none" }
}

/** How a project's places are read:  see `OutputProfile.data`. */
export type OutputDataProfile = {
  /** How reads are written:  the only one so far, RTK Query's. */
  adapter: "rtk-query"
  /**
   * The app's one API object, which each feature adds its endpoints to.
   * - `tagTypes`:  the tag types it declares;  any other an endpoint needs, the feature adds itself.
   */
  api: { object: string; from: string; tagTypes?: string[] }
  /** Files whose endpoints are reused when a read's method and path match. */
  reuse?: string[]
  /** Each place, by its project and name (`@spell/examples/PublicServers#jsonplaceholder`). */
  places: Record<string, PlaceMap>
  /**
   * The type of a saved thing's `id`, as the app's server sends it.  Default:  `number`.
   * - `"string"` for a server whose ids are text:  `id: string`, and `builder.query<Todo, string>`.
   * - One for the whole app, every saved type.
   */
  idType?: "number" | "string"
  /**
   * Types the app already has, by the type's name as Spell writes it:  `{ Ticket: { from: "@/types/desk" } }`,
   * `{ DeskAgent: { name: "Agent", from: "@/types/desk" } }`.
   * - Imported from there (`import type`), by `name` when the app calls it something else;  never written to `types.ts`.
   * - Its fields are read by its server's names, as ever, and its id by the name its place gives it
   *   (`its id is its "ticket_no"`:  `ticket.ticket_no`), as the app's own type has no `id` of Spell's making.
   */
  types?: Record<
    string,
    ImportRef & {
      /**
       * Fields its server sends that the app's type doesn't declare, by the server's name (`opened_at`):
       * each is read with its type said, `ticket.opened_at as string | undefined`, as the app's type can't say it.
       */
      undeclared?: string[]
    }
  >
  /** Pause polling while the tab is hidden. */
  pauseHiddenPolling: boolean
  /**
   * The app's own tag type for a type's endpoints, when it has one:  `{ PlaceholderUser: "Person" }`.
   * - Keyed by the type's name as `types.ts` writes it (after `names.types`).
   * - A type it doesn't name is its own tag type.
   */
  tags?: Record<string, string>
}

/**
 * The app's shared files a new page touches:  the export command prints a patch to them, never writes them.
 * - Each is a path under `app.src`.
 */
export type OutputShellProfile = {
  /** The route constants, and the object holding them:  `{ file: "app/routes.ts", object: "ROUTES" }`. */
  routes: { file: string; object: string }
  /** The router, which loads each page lazily. */
  router: { file: string }
  /** The side menu's sections and items. */
  nav: { file: string }
  /** The breadcrumb table:  each address's trail. */
  breadcrumbs: { file: string }
  /**
   * The side menu's section a new page goes in, which also names its key in the routes object
   * and its address's start:  `{ title: "Explore", icon: "ListTodo" }` is `ROUTES.explore.jsonPlaceholder`,
   * `/explore/jsonplaceholder`, the trail `Explore > JSONPlaceholder`.
   * - `icon`:  the menu item's icon, one of the icon module's (`iconsFrom`);  default the section's last item's
   * - None:  the page's feature is its section (`Public Servers`, `/public-servers/...`)
   */
  section?: { title: string; icon?: string }
}

/**
 * The app's checks, each a command line run in the app's checkout, in this order;  any left out is skipped.
 * - Split on spaces:  no shell quoting.
 * - `{files}`, in `lint` and `test`:  the files written, relative to the checkout;  for `test`, the page tests only.
 */
export type ReactChecks = {
  /** The type check:  `npx tsc -b --noEmit`. */
  typecheck?: string
  /** The linter:  `npx eslint {files}`. */
  lint?: string
  /** The tests:  `npx vitest run {files}`. */
  test?: string
  /** The build:  `npx vite build`. */
  build?: string
}

/** How drawing looks in the app:  layout words to its classes. */
export type OutputLayoutProfile = {
  /** A stack's `spacing` words, `sm`, as a gap class:  `gap-2`. */
  spacing: Record<string, string>
  /** A text's `color`, `size` and switches (`bold`, `all-caps`) as classes:  `grey` => `text-muted-foreground`. */
  text: Record<string, string>
  /**
   * Classes a text word brings with it, the app's habit, when the text says no `color` of its own:
   * `{ small: "text-muted-foreground" }`, small print is grey.
   */
  textAlso?: Record<string, string>
  /** The classes of an `<article>` holding a thing's drawing of several elements, with no stack:  `flex flex-col gap-2`. */
  article?: string
  /** A header's `size` as a heading tag and its classes. */
  headers: Record<string, { tag: "h1" | "h2" | "h3" | "h4"; className: string }>
  /** A link's classes. */
  link?: string
  /** A `<container>`'s classes, a centred column of the page's width:  `mx-auto w-full max-w-5xl`;  none, a plain `<div>`. */
  container?: string
  /** The classes of the words a read that failed says (`if that fails say "..."`). */
  failed?: string
  /**
   * A page's outermost element, when its drawing is one stack:  its tag, the classes it takes in place of the stack's
   * own, and any other attributes, as written:
   * `{ tag: "section", className: "grid gap-6 p-6", props: ['role="main"'] }`.
   */
  page?: { tag?: string; className: string; props?: string[] }
  /**
   * The app's component for a page's title:  the header that starts a page's drawing, with the text right after it
   * as its description, `<PageHeader title="Tickets" description="..." />`.
   * - `props`:  the prop its title goes in (`title`), and its description (`description`).
   * - Left out, the header and the text are written as ever.
   */
  pageHeader?: ImportRef & { component: string; props: { title: string; description?: string } }
  /** The classes of a `<label>` wrapped around a control (`ComponentMap.label`). */
  label?: string
  /** The classes of a control's own label beside it (`ComponentMap.label`, `"for"`), and of the row holding the two. */
  labelFor?: { row?: string; label?: string }
  /** The classes of a row holding a control and what's drawn after it (`ComponentMap.children`). */
  row?: string
  /**
   * How an `<icon>` looks, for an app with no Spell UI (`spellUi: false`):  it's drawn as the app's icon component
   * itself (`icons`), `<Clock className="size-3 text-muted-foreground" aria-hidden />`.
   * - `className`:  every icon's classes;  `size`, `color`:  the classes of each of its words (`small`, `grey`), an
   *   icon saying no size taking `medium`'s
   * - Left out:  an `<icon>` is drawn as `ui` says, as any tag is.
   */
  icon?: { className?: string; size?: Record<string, string>; color?: Record<string, string> }
  /**
   * A design's own style declarations as the app's classes, each said as one `property: value`:
   * `{ "min-width: 0": "min-w-0", "white-space: nowrap": "whitespace-nowrap" }`.
   * - On a layout tag (a stack, a text, a header, a link, a container), each declaration named here is its class;
   *   any other, or one on another tag, is left out and said in a note, never dropped silently.
   * - Matched however it's spaced or cased (`Min-Width:0`).
   */
  styles?: Record<string, string>
}

/**
 * Spell UI in the app:  its wrappers' React, and its token bridge (`ReactWrappers`).
 * - Each optional:  left out, the export's guess (`react`) or Spell UI's own (`tokens`).
 */
export type OutputSpellUIProfile = {
  /**
   * The React the wrappers are written for:  18 sets properties and hears events through a ref;  19 does that itself.
   * - Default:  the major version of `react` in the app's `package.json`, else 18.
   */
  react?: 18 | 19
  /**
   * Spell UI's tokens from the app's, each a CSS value:  `{ "--ui-primary": "hsl(var(--primary))" }`.
   * - Written into the bridge's sheet on `:root`, unlayered, so they win over Spell UI's own.
   */
  tokens?: Record<`--ui-${string}`, string>
  /** The class the app's own dark mode puts on `<html>`, which Spell UI's scheme follows.  Default:  `dark`. */
  darkClass?: string
}

/** The app's router, as a page uses it:  see `OutputProfile.routing`. */
export type OutputRoutingProfile = {
  /** The router library:  the only one so far, React Router's (`react-router-dom`). */
  adapter: "react-router"
  /**
   * The app's own link to one of its pages, when it has one.  Default:  React Router's `Link`.
   * - `name`:  what it's called in its module, when the page calls it something else
   *   (`import { ScopedLink as Link }`).
   * - A link to another site stays an `<a href>`, opened in a new tab, as ever.
   */
  link?: ImportRef & { component: string }
  /**
   * How a page's address is written where it's linked or gone to.
   * - `"routes"` (the default):  from the routes object (`shell.routes`), `${ROUTES.work.ticket}/${number}`
   * - `"literal"`:  as text, `/work/ticket/${number}`
   */
  addresses?: "routes" | "literal"
  /**
   * The app's own functions that make a page's address, by the page's Spell name:
   * `{ "Ticket Screen": { use: "ticketPath", from: "@/app/routes" } }` writes `ticketPath(ticket.number)`.
   * - Called with the page's address values, in the order its address has them.
   */
  paths?: Record<string, HelperMap>
  /**
   * A value kept in the address's query (`{?tab}`), when it changes:  `"replace"` (the default) rewrites the address
   * where it is, so Back leaves the page;  `"push"` adds a step Back undoes.
   */
  query?: "replace" | "push"
}

/** Everything the React writer is told about the app it writes for. */
export type OutputProfile = {
  /** The app's layout and conventions. */
  app: OutputAppProfile
  /** How its places are read. */
  data: OutputDataProfile
  /** Its shared files a new page touches. */
  shell: OutputShellProfile
  /** The checks the export command runs in the app's checkout once it has written:  none, none run. */
  checks?: ReactChecks
  /** Spell views the app already has a component for, by the view's Spell name:  `"page head"`. */
  views: Record<string, ComponentMap>
  /**
   * Spell UI tags, by tag:  the app's component first, else Spell UI's element through its wrapper
   * (never, with `spellUi: false`).
   * - A key may name one attribute and its value, `"popup[open-on=click]"`:  it draws the tags that say so,
   *   and the plain key (`popup`) the rest.  `leftOut` takes the same keys.
   */
  ui: Record<string, ComponentMap | ElementMap>
  /**
   * The app's router.  With it, a link to a page is the app's link component, a page's address values are read
   * from the address (`useParams`, `useSearchParams`), and `go to` is `navigate(...)`.
   * - Left out (the default):  a link is an `<a href>`, and `go to` and `the address of` stop the export, as ever.
   */
  routing?: OutputRoutingProfile
  /**
   * Spell's icon names to the app's icon components:  `close` => `X`.
   * - A Lucide name (`lucide:arrow-up-right`) needs none:  it's lucide-react's component of that name (`ArrowUpRight`).
   */
  icons: Record<string, string>
  /** The module the icons come from.  Default:  `lucide-react`. */
  iconsFrom?: string
  /**
   * Where Spell UI's wrapper for an element goes, `{Wrapper}` its name (`UiComment`), for an element `ui` names
   * without a `wrapper`, or doesn't name.  Default:  `@/components/spell-ui/{Wrapper}`.
   */
  wrappers?: string
  /**
   * Spell UI in the app:  which React its wrappers are written for, and its token bridge (`OutputSpellUIProfile`).
   * - `false`:  the app ships NO Spell UI, so every Spell UI tag is drawn by one of the app's own components (`ui`).
   *   - A tag `ui` names no component for stops the export, naming the tag and the page or view it's in.
   *   - No wrapper is written or imported, nor the files they share (`useElement.ts`, the token bridge), and the
   *     export prints no Spell UI setup:  nothing written names `spell-ui`.
   *   - An entry of `ui` asking for a wrapper (`ElementMap`) stops the export too, once, naming the entry:
   *     the profile says two things at once.
   *   - Layout words (`stack`, `text`, `header` ...), the project's own views and plain HTML are written as ever.
   * - Left out (the default):  a tag with no component is Spell UI's own element, through its wrapper.
   */
  spellUi?: OutputSpellUIProfile | false
  /**
   * Tags the app has nothing for YET, each with why:  `{ popup: "the desk has no popovers yet" }`.
   * - Keyed by the tag in words, one of Spell UI's (`popup`) or a view of the project's (`agent picker`).
   * - Each is left out of what's drawn, with everything inside it, and the export says so every time, with the
   *   page or view it's in and the why:  never silently.
   * - What nothing else draws once they're gone isn't written:  a view only they draw (one page exported alone),
   *   a view's state only they are handed, the actions that only set that state, and a click that only runs one
   *   (its link is drawn as its words alone).
   * - Without it, such a tag stops the export, as ever.
   */
  leftOut?: Record<string, string>
  /** How drawing looks. */
  layout: OutputLayoutProfile
  /**
   * The app's own helpers, for Spell's value helpers it has one for.
   * - Keyed by the core helper's name (`dateAs`), or by the Spell words that say it (`"as a date and time"`):
   *   see `ReactValues.HELPER_WORDS`.
   * - Called with the core helper's values, in order:  `formatDate(post.created)`.
   * - Also for one of the project's own functions, by its words, a `...` for each value it's handed
   *   (`"the shown name of ... in ..."`):  the app's function called in its place, handed the same values, and
   *   the project's never written.
   */
  helpers: Record<string, HelperMap>
  /**
   * Names the app wants in place of the ones Spell makes.
   * - `types`:  a type's name as Spell writes it (`Comment`) => the app's (`PostComment`), in `types.ts`, in
   *   components and in the endpoints named after it
   * - `endpoints`:  an endpoint's name as Spell makes it (`getJsonplaceholderUserPosts`) => the app's (`getUserPosts`);
   *   its hook follows (`useGetUserPostsQuery`)
   * - `pages`:  a page's name as the design has it (`Queue Screen`) => the app's (`Queue`):  its component, its file,
   *   its test
   */
  names?: { types?: Record<string, string>; endpoints?: Record<string, string>; pages?: Record<string, string> }
}

/** `profile`, checked against `OutputProfile`:  a profile file's default export. */
export function defineOutputProfile(profile: OutputProfile): OutputProfile {
  return profile
}
