/**
 * The English vocabulary of `<ui-table>`:  every name the tag uses.
 * - Its tag, attributes (each with its kind and allowed values), events, slots, parts and texts.
 *   The shape is `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - Class words come out through `ClassBuilder`, in Fomantic's grammar, and are MIRRORED onto the slotted
 *   `<table>` (see `UITable`):  `<ui-table size="small" celled appearance="very-basic" stuck="head first">` =>
 *   `ui small celled very basic head stuck first stuck table`.
 * - Row / cell classes (`positive`, `red marked`, `collapsing`, `four wide` ...) are the author's,
 *   on native `tr` / `td` / `th`:  no attribute here.
 * - Or ROWS AND CELLS as tags, with no native table:  `<ui-row>` and `<ui-cell>` (epic `ui-gaps` P7, for drawings,
 *   which hold no native HTML).  The table then owns them (`ownsParts`), and the same class words style them.
 * - NOTE: `columns` is Fomantic's (and `<ui-grid>`'s) equal-width COUNT (`four column`);
 *   the data-mode column list is `column-defs` (`columnDefs`), so the two never collide.
 */

import type { E } from "spell/ui/core"

/****************
 * ### `tableVocabulary`
 * The names of `<ui-table>`, a native `<table>` (slotted, or rendered from `rows`) in Fomantic's table look,
 * or its own `<ui-row>`s and `<ui-cell>`s.
 ****************/
export const tableVocabulary = {
  tag: "ui-table",
  icon: "table",
  topics: ["tables", "data display", "basic", "collections"],
  // the shared `height`, `min-height` and `max-height`
  heights: true,
  aka: ["data table", "data grid", "grid", "spreadsheet"],
  skeleton: "long line, 4 line paragraph",
  noun: "table",
  partOfSpeech: "structure",
  description: "A table displays a collection of data grouped into rows.",
  attributes: [
    {
      name: "size",
      group: "appearance",
      kind: "size",
      description: "Text size, `mini` ... `massive`;  `medium` is the default."
    },
    {
      name: "color",
      group: "appearance",
      kind: "color",
      description: "Coloured top edge;  with `inverted`, a coloured fill."
    },
    { name: "celled", group: "layout", kind: "keyOnly", description: "Borders between cells." },
    { name: "collapsing", group: "layout", kind: "keyOnly", description: "As narrow as its content (`width: auto`)." },
    {
      name: "definition",
      group: "appearance",
      kind: "keyOnly",
      description: "First column is a definition column;  blank corner."
    },
    {
      name: "fixed",
      group: "layout",
      kind: "keyOnly",
      description:
        "`table-layout: fixed`;  overflowing cell text is cut with `…`.  Rows and cells too:  never wider than its " +
        "box, each column its cell's `width`, or an equal share of what's left, never narrower than its `min-width` " +
        "(read from the header row);  text inside an element in a cell is cut too, and a stack's buttons, icons and " +
        "tick boxes keep their size.  With `single-line`, each cell's text on one line."
    },
    { name: "inverted", group: "appearance", kind: "keyOnly", description: "For dark backgrounds:  the dark scheme." },
    {
      name: "selectable",
      group: "behaviour",
      kind: "keyOnly",
      description: "Body rows highlight on hover, and show the pointer."
    },
    {
      name: "editable",
      group: "behaviour",
      kind: "keyOnly",
      description:
        "Data mode:  people edit the cells like a spreadsheet.  A cell cursor (arrows, Tab, Enter, Home / End), " +
        "typing or F2 opens the cell's editor (by its column's `type`), Escape puts it back;  the last, empty row " +
        "adds one;  Delete clears a cell, ⌘ / Ctrl + Delete removes its row;  a pasted block of cells (from Excel or " +
        "Sheets) fills from the cursor.  Each change is sent as `ui-editing` first:  square cells on a hairline grid " +
        "while it's on, in every theme."
    },
    {
      name: "single-line",
      group: "appearance",
      kind: "keyOnly",
      description: "No wrapping:  every cell's text stays on one line (`single line`)."
    },
    {
      name: "header-font",
      group: "appearance",
      kind: "string",
      description:
        "How its header cells' letters look, the shared `font`'s words, several at once:  " +
        '`header-font="typewriter all-caps 11"`.  Every header cell:  a native table\'s `th`s in its `thead`, a ' +
        "header row's `<ui-cell>`s.  The body keeps its own letters.  `highlight`, `subscript` and `superscript` " +
        "draw nothing here."
    },
    {
      name: "sortable",
      group: "behaviour",
      kind: "keyOnly",
      description:
        "Header cells sort the table:  click / Enter / Space dispatches `ui-sorting`;  the sorted one gets " +
        '`aria-sort`.  Opt a header out with `data-sortable="false"` (or Fomantic\'s `class="disabled"`).'
    },
    {
      name: "appearance",
      group: "appearance",
      kind: "multiple",
      values: ["basic", "very-basic", "striped", "structured"],
      classes: { "very-basic": "very basic" },
      replaces: [
        { from: "basic", value: "basic", values: { very: "very-basic" } },
        { from: "striped", value: "striped" },
        { from: "structured", value: "structured" }
      ],
      description:
        "The look, several words at once:  `basic` (no header fill), `very-basic` (no outer border or edge " +
        "padding either), `striped` (every other body row tinted), `structured` (collapsed borders, for " +
        '`rowspan` / `colspan` headers).  Old names:  `basic` (`basic="very"`), `striped`, `structured`.'
    },
    {
      name: "padding",
      group: "layout",
      kind: "valueOnly",
      values: ["xs", "compact", "md", "lg"],
      classes: { xs: "very compact", md: "padded", lg: "very padded" },
      replaces: [
        { from: "compact", value: "compact", values: { very: "xs" } },
        { from: "padded", value: "md", values: { very: "lg" } }
      ],
      description:
        "Cell padding:  `xs` and `compact` less, `md` and `lg` more.  " +
        'Old names:  `compact` (`compact="very"` is `xs`), `padded` (`padded="very"` is `lg`).'
    },
    {
      name: "attach-to",
      group: "layout",
      kind: "valueOnly",
      values: ["both", "top", "bottom"],
      classes: { both: "attached", top: "top attached", bottom: "bottom attached" },
      replaces: ["attach", { from: "attached", value: "both" }],
      description:
        "Joins a segment or another table:  `both` (in the middle), `top` or `bottom`.  Old names:  `attach`, `attached`."
    },
    {
      name: "stackable",
      group: "layout",
      kind: "keyOrValueAndKey",
      values: ["tablet"],
      description:
        "Opts in to stacking:  rows become blocks on a viewport below 768px (`stackable`), " +
        'or below 992px too (`stackable="tablet"`).  Without it a table never stacks:  wider than its box, ' +
        'it scrolls sideways in it.  `stack-by="container"` follows the table\'s OWN width instead.'
    },
    {
      name: "stack-by",
      group: "layout",
      kind: "enum",
      values: ["viewport", "container"],
      description:
        "What `stackable` measures:  the `viewport` (Fomantic's way, the default), or the table's own width " +
        "(`container`:  a table in a narrow column of a wide screen).  Nothing without `stackable`.  " +
        "Also a token for a whole region or page:  `--ui-table-stack-by: container`;  the attribute wins.  " +
        "Neither:  the page-wide `--ui-stack-with` (`<ui-root stack-with>`;  `page` ~== `viewport`)."
    },
    {
      name: "unstackable",
      group: "layout",
      // a plain flag, not a class word:  it draws nothing
      kind: "boolean",
      description:
        "Old word, kept so old markup still reads:  it does nothing now, as no table stacks " +
        "without `stackable` (epic `epic-engine` T176)."
    },
    {
      name: "scrolling",
      group: "layout",
      kind: "keyOrValueAndKey",
      values: ["short", "very short", "long", "very long"],
      description:
        "Caps the height and scrolls, head and foot stuck;  `short` / `very short` / `long` / `very long` " +
        "change the cap.  The scroller becomes a focusable, named region."
    },
    {
      name: "overflowing",
      group: "appearance",
      kind: "keyOrValueAndKey",
      values: ["short", "very short", "long", "very long"],
      description: "Like `scrolling`, both ways, with nothing stuck;  same height steps."
    },
    {
      name: "stuck",
      group: "appearance",
      kind: "multiple",
      values: ["head", "foot", "first", "last"],
      description:
        'Sticky parts:  `stuck="head"` (the `thead`), `foot`, `first` / `last` column;  several at once, ' +
        'e.g. `stuck="head first"`.'
    },
    {
      name: "columns",
      group: "layout",
      kind: "width",
      values: "widths",
      widthClass: "column",
      description: "Equal-width column count, `1` ... `16` (or `1/4`, `25%`):  `four column`."
    },
    {
      name: "align",
      group: "layout",
      kind: "textAlign",
      replaces: ["text-align"],
      description: "Text alignment of every cell.  Old name:  `text-align`."
    },
    {
      name: "vertical-align",
      group: "layout",
      kind: "verticalAlign",
      description: "Vertical alignment of every cell."
    },
    {
      name: "sort-column",
      group: "behaviour",
      kind: "number",
      description:
        "Index of the sorted column (0-based, counting `colspan`s);  set by people's clicks unless the app " +
        "controls it."
    },
    {
      name: "sort-direction",
      group: "behaviour",
      kind: "enum",
      values: ["ascending", "descending"],
      description: "Direction of `sort-column`;  a newly sorted column starts `ascending`."
    },
    {
      name: "sort",
      group: "behaviour",
      kind: "json",
      reflect: false,
      description:
        "The page's sort it shows and sets, `{ by, descending }` (`TableSortValue`):  the header whose `sort` is its " +
        "`by` is the sorted one, so `sort-column` and `sort-direction` follow it.  A header click asks for the next " +
        "(`ui-sorting`, with `sort`):  that header's again flips it, another's starts it `ascending`.  With it, a " +
        "header with no `sort` doesn't sort."
    },
    {
      name: "search",
      group: "behaviour",
      kind: "json",
      reflect: false,
      description:
        "The page's search it shows and sets, `{ texts }` (`TableSearchValue`), each text by a header's `search`:  " +
        "each header with a `search` has a box in a row of its own under the headings, holding its text, so every " +
        "box lines up.  Typing in one asks for the " +
        "next (`ui-searching`, with `search`);  not cancelled, the table holds it.  The table never filters its own " +
        "rows:  the page reads them again.  `onPage`, the `search`es matched on the page rather than by the rows' " +
        "server:  their boxes are marked, quietly."
    },
    {
      name: "resizable-columns",
      group: "behaviour",
      kind: "boolean",
      description:
        "Rows and cells:  people drag a handle on each header cell's right edge to widen or narrow its column, never " +
        "narrower than its heading's words;  a double-click fits the column to its widest value (the rows drawn), " +
        "and the focused handle steps it with Left / Right (Shift:  ten steps).  Every other column keeps its width:  " +
        "in a `fixed` table a column with no `width` gives up room as another grows, then the table scrolls " +
        "sideways.  Each change is sent as `ui-column-resized`, to keep and hand back as the head's `width` (or " +
        "`min-width`, a column sharing what's left).  Not `resizable`, which drags the table's height."
    },
    {
      name: "client-sort",
      group: "advanced",
      kind: "boolean",
      description:
        "Slotted tables:  reorder the `tbody` rows by the sorted column's cell text on `ui-sorting` (numeric-aware).  " +
        "Off, the app sorts its own rows."
    },
    {
      name: "column-defs",
      group: "content",
      kind: "json",
      reflect: false,
      description:
        "Data mode:  `TableColumn[]` (`key`, `header`, `textAlign`, `sortable`, `width`;  for `editable`, `type`, " +
        "`choices`, `readOnly`;  a `link`'s `idKey`, the key holding its row's id, which its cells show as a link " +
        "and sort by, never reading `key`);  default the first row's keys (its `toJSON()`'s, for a row that has one)."
    },
    {
      name: "caption",
      group: "content",
      kind: "string",
      description:
        "The table's title, drawn above it and naming it for screen readers.  The `caption` slot is its rich " +
        "version;  a native table's own `<caption>` wins."
    },
    {
      name: "rows",
      group: "content",
      kind: "json",
      reflect: false,
      description:
        "Data mode:  `Record<string, unknown>[]`, or any list of them (an iterable);  with no slotted `<table>`, " +
        "the element renders one (text only) into its light DOM."
    }
  ],
  events: [
    {
      name: "ui-editing",
      detail: "TableEditDetail",
      cancelable: true,
      description:
        "`editable`:  cells were changed, a row added or removed, as `{ edits, originalEvent }` (`TableEdit[]`, " +
        "one keystroke, paste or click together).  Not cancelled, the table shows them in new `rows` of its own;  " +
        "`preventDefault()` when the page writes them itself (a Spell program's things), and hands the table its rows."
    },
    {
      name: "ui-column-resized",
      detail: "TableColumnResizeDetail",
      description:
        "`resizable-columns`:  a column's handle was let go, stepped with a key or double-clicked, as " +
        "`{ column, key, width, flexible, originalEvent }`:  `width` in whole px, to keep and give back as its head's " +
        "`width`, or with `flexible` (a `fixed` table's column with no `width`), its `min-width`."
    },
    {
      name: "ui-searching",
      detail: "{ key: string, text: string, search: TableSearchValue, originalEvent?: Event }",
      cancelable: true,
      description:
        "With a `search`:  a header's box was typed in;  `preventDefault()` keeps the current search (a Spell page " +
        "cancels it and sets its own, which the table then shows)."
    },
    {
      name: "ui-sorting",
      detail:
        '{ column: number, key?: string, direction: "ascending" | "descending", sort?: TableSortValue, originalEvent?: Event }',
      cancelable: true,
      description:
        "A header was activated;  `preventDefault()` keeps the current sort (and skips data / `client-sort` " +
        "reordering)."
    }
  ],
  slots: [
    { name: "", description: "One native `<table>`, or `<ui-row>`s of `<ui-cell>`s." },
    { name: "caption", description: "The rich version of `caption`:  links, emphasis, an icon." }
  ],
  parts: [
    {
      name: "caption",
      description: "The caption above the table (`caption`)."
    },
    {
      name: "scroller",
      description:
        "Box around the slotted table;  scrolls (a focusable, named region) with `scrolling` / `overflowing`, " +
        "and sideways, its height uncapped, while a table that doesn't stack is wider than it."
    },
    {
      name: "search-row",
      description: "With a `search`:  the row under the headings holding their boxes, a cell per heading."
    },
    {
      name: "search",
      description: "A heading's box, in the search row:  Spell UI's field, small, filling its column."
    },
    {
      name: "on-page",
      description:
        "The same box, while its text is matched on this page, over the rows read, not by their server " +
        "(`search`, its `onPage`)."
    }
  ],
  states: [
    {
      name: "rows",
      description: "Set while it holds `<ui-row>`s rather than a native table:  a CSS grid, its rows subgrids."
    },
    {
      name: "resizable-columns",
      description:
        "Set while its columns are resized by people (`resizable-columns`, rows and cells):  each cell fills its " +
        "column, never its own `width`."
    },
    {
      name: "captioned",
      description: "Set while it draws its own caption (`caption`, or the `caption` slot)."
    },
    {
      name: "attached",
      description: "Set while `attach-to` is set (any edge):  the host drops the outer margin it carries."
    },
    {
      name: "search-row",
      description: "Set while it draws a search row under the headings (`search`, and a header with one)."
    },
    { name: "attached-top", description: "Set while `attach-to` is `top`:  the host keeps only its top margin." },
    {
      name: "attached-bottom",
      description: "Set while `attach-to` is `bottom`:  the host keeps only its bottom margin."
    }
  ],
  texts: [
    { key: "search", text: "Search", description: "A heading's box, in the search row:  its name, and its hint." },
    {
      key: "search-on-page",
      text: "Matched on this page, among the rows read",
      description: "A box's title while its text is matched on the page, not by the rows' server."
    },
    { key: "delete-row", text: "Delete row", description: "`editable`:  the button at a row's end that removes it." },
    {
      key: "new-row",
      text: "New row:  type to add one",
      description: "`editable`:  the empty last row's name, read out as the cursor reaches it."
    },
    {
      key: "label",
      text: "Table",
      description: "Name of the scrolling region when the host has no `aria-label` and the table no `<caption>`."
    }
  ],
  ownsParts: ["row", "cell"]
} as const satisfies E.ComponentVocabulary
