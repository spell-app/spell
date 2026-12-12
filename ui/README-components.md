# Spell UI's components

```html example
<ui-form>
  <form method="dialog">
    <ui-field>
      <label for="form-first-name-1">First Name</label>
      <ui-input id="form-first-name-1" name="first-name" placeholder="First Name"></ui-input>
    </ui-field>
    <ui-field>
      <label for="form-last-name-2">Last Name</label>
      <ui-input id="form-last-name-2" name="last-name" placeholder="Last Name"></ui-input>
    </ui-field>
    <ui-field>
      <ui-checkbox name="terms">I agree to the Terms and Conditions</ui-checkbox>
    </ui-field>
    <ui-button type="submit">Submit</ui-button>
  </form>
</ui-form>
```

<picture><source media="(prefers-color-scheme: dark)" srcset="images/readme/README-components.1.dark.png"><img src="images/readme/README-components.1.png" width="840" height="275" alt="What that markup draws:  First Name and Last Name fields, a checkbox for the terms, and a Submit button"></picture>
<!-- picture of the example above: 31a4dba2bbc7 -->

_The first example on Form's docs page, drawn by `spell readme pictures`:  GitHub shows the picture, as it runs no elements._

That form is four families, not one:  Form, Input, Checkbox and Button.
Inside a `<ui-root>`, each loads the first time the page uses one of its tags.
Besides the loader and placeholders every root carries, the rest of the library is never fetched.
The form doesn't even import the controls it checks:  it validates whatever it holds, native ones included.

The catalogue below gives every family a line, and the line includes the names other libraries use.
So search this page for the name you already know.
"Datepicker" finds Calendar, "snackbar" finds Toast, and "skeleton" finds Placeholder.
"Drawer" finds two, Flyout and Sidebar, and that one is a real choice ([below](#when-two-families-look-alike)).

## A family is a folder, and a row

A FAMILY is one folder of [`src/components/`](src/components/), and its tags are defined together:
`ui-button/` holds `<ui-button>`, and the `<ui-buttons>` and `<ui-or>` that go with it.
Everything else counts in families.
The root imports one the first time the page uses any of its tags, the catalogue gives it one row,
and its docs page covers every tag in it.

- The root finds a tag's family in a catalog generated from the vocabularies, never guessed from the name:
  `<ui-header>` loads `ui-parts`.
  The whole load, step by step, is on [the front page](README.md#you-write-tags-and-the-root-does-the-importing).
- With no root, import the family yourself, and importing it defines its tags:
  its name, today and 🌱 on npm, is in [the front page's other ways to load](README.md#other-ways-to-load).
- A row works the same from plain HTML or any framework, because each tag is an element:
  [README-frameworks.md](README-frameworks.md) has the rules and the recipes.
- A tag the root can't find stays an unknown element, its text unstyled, but it doesn't fail quietly.
  Misspell one (`<ui-buton>`) and the root fires `ui-error` with the reason `unknown`,
  and the console says `<ui-buton> didn't load (unknown)`.

The groups are Fomantic UI's four, and they sort by what a piece is, not what it's for:
a Dropdown and a Modal are both Modules, because both have behaviour.
Then come the generic content parts, and the families Spell UI added.
- Looking by purpose instead?
  The docs site's nav files every tag under each of its topics:  Date & time, Dialogs, Overlays ...
- A family Spell UI added still files under the Fomantic group its topics name,
  so the last group isn't all of them:  Include sits in Modules, and Tree diagram in Views.
- Coming from Semantic UI or Fomantic UI, you know these groups already;
  [README-migrating.md](README-migrating.md) maps the rest.

What each column holds, and where it stops:
- **Picture:**  the first example on the family's page, shot headless and trimmed.
  A blank one means that example is only a button that opens something (Modal, Flyout, Toast, Popup ...)
  or grey placeholder bars (Segment, Grid, Rail ...):  the page shows the real thing.
- **Family:**  a link to its page of the Spell UI site, every example live with its markup a click away.
  - The page is a Spell file in the app's guides (its `Usage.spell`), so on GitHub the link shows its source.
    The page server, from a checkout of the kit, shows the page at its address, `/components/ui/button`
    ([setup from zero](https://github.com/spell-app/spell/blob/main/README.md#setup-from-zero), then [README-site.md](README-site.md)).
  - *(In progress)* marks the three not done yet:  Property Editor, Section and Theme Editor.
- **Tags:**  every tag of the family;  one with a docs page of its own is linked (`<ui-textarea>`, `<ui-radio>`).
- **What it is:**  the main tag's one-line description, from its vocabulary.
- **Also called:**  the first four names other libraries and everyday speech give the main tag (its `aka`).
  A vocabulary may hold more (Tree diagram's has nine, "org chart" and "AST" among them),
  and the docs site's search finds every one.

## When two families look alike

A few families are near-twins:  their one-line descriptions could swap rows, and nobody would notice.
Here's what actually separates them.

<details>
<summary>Select, Dropdown or Search:  the browser's own list, a list Spell UI draws, or a query box</summary>

<img src="docs/images/components/ui-select.png" width="236" height="57" alt="A Select:  a closed box reading Pet">
<img src="docs/images/components/ui-dropdown.png" width="64" height="26" alt="A Dropdown:  the word File, and a caret">
<img src="docs/images/components/ui-search.png" width="247" height="55"
  alt="A Search:  a rounded box with a magnifying glass">

_Their first examples:  a Select, a Dropdown made into a File menu, and a Search._

- **Select** is a native `<select>` in the shadow root:
  keyboard, type-ahead and screen readers get the browser's own behaviour.
  - Where the browser has the customizable select (`appearance: base-select`), Spell UI styles its picker and rich
    options;  elsewhere (Safari before 27, Firefox) it's the plain native picker, in the same closed box.
  - `multiple` makes it a native list box.
- **Dropdown** draws its own combobox and listbox, for what a native select can't do:
  - type to filter (`search`), and offer what was typed as a new option (`allow-additions`)
  - choose several, each shown as a label (`multiple`)
  - be a menu of actions:  its first example is a File menu
- **Search** is a text box with results under it, and its value is the text typed, not a choice from a list.
  - The results come from a `source` property, or from a server through a `url` with `{query}` in it.
  - `category` groups them.
- All three are form controls:  give one a `name`, and a `<form>` submits it.

</details>

<details>
<summary>Modal, Flyout, Sidebar or Dimmer:  mid-page, in from an edge, beside the content, or over one element</summary>

- **Modal** is a `<dialog>` shown with `showModal()`:  in the middle, over everything, the page behind it inert.
- **Flyout** is the same kind of dialog, sliding in from an edge:
  `position` picks left (the default), right, top or bottom.
- **Sidebar** runs along one edge of a `<ui-pushable>`, not the window,
  and moves or dims the `<ui-pusher>` beside it:  `transition` says how (over it, pushing it, from under it ...).
  - So it can live inside a segment, which a dialog in the top layer can't.
  - `persistent` makes it part of the page, an `<aside>`:  nothing dimmed, and focus stays where it was.
- **Dimmer** covers its parent and centres its content over it:
  a busy overlay, or a caption on hover (`show-on="hover"`).
  `page` makes it cover everything, as a modal.
- Escape and a click outside close the first three, a `persistent` sidebar aside;
  `closedby` changes that, as it does on a native `<dialog>`.

</details>

<details>
<summary>Message, Toast, Nag or Popup:  in the flow, for a few seconds, until dismissed, or at one element</summary>

<img src="docs/images/components/ui-message.png" width="489" height="88"
  alt="A Message:  a tinted box headed Changes in Service">
<img src="docs/images/components/ui-nag.png" width="489" height="45"
  alt="A Nag:  a dark bar reading Look, I am a nag!, with a close button">

_A Message and a Nag.  Toast and Popup have no picture:  their first examples are buttons that open one._

- **Message** sits in the page beside what it explains, tinted by `state` (`error`, `success` ...);
  `dismissible` adds a close button.
- **Toast** is a short notice that closes itself.
  - `UI.toast({ ... })`, from script, stacks one at the top right and closes it after 3000 ms.
  - A `<ui-toast>` written in the page is an ordinary block, where you put it, until its `display-time` runs out
    (`auto` is reading time, at 120 words a minute).
  - It never takes focus, and its countdown pauses while the pointer or focus is on it.
- **Nag** is a bar that stays until it's dismissed, and can remember that it was:
  `key` names the memory, kept in `localStorage` or a cookie for `expires` days, or in `sessionStorage`.
- **Popup** is anchored to one element (`for`, else the element just before it),
  and opens on hover, focus, click or only from script (`open-on`).
  On hover it stays open while the pointer is over it, so its text can be read and selected.

</details>

<details>
<summary>Segment, Card, Section, Panel or Accordion:  a box, a playing card, or three ways to fold</summary>

<img src="docs/images/components/ui-section.png" width="489" height="51"
  alt="A Section:  the title Getting started, over a line of text"><br>
<img src="docs/images/components/ui-panel.png" width="249" height="142"
  alt="A Panel:  a tinted box headed Theme, holding a name field and a slider">

_A Section and a Panel, Spell UI's own:  Fomantic has neither._

- **Segment** groups anything in a box:  `appearance="raised"`, `piled` or `stacked`;
  or no box at all, with `basic`, or `vertical` for a band across the page.
- **Card** is a playing card:  an image on top, then content parts (a header, meta, a description),
  then an extra footer.  `link` makes the whole card go somewhere on a click.
- **Section** is a titled block with a real heading, `<h2>` unless it's nested or `level` says otherwise.
  `collapsible` lets its title fold it, and `open="false"` starts it folded;
  `sticky` keeps its title in view while you scroll through it.
- **Panel** is a Section dressed as an inspector:  a tinted box of fields under a header band, with sub-heads that
  fold.  It takes every Section attribute.
- **Accordion** is a stack of title and content pairs on the browser's own `<details>`:
  one open at a time unless `exclusive="no"`, and find-in-page opens a closed one.
- Accordion, Section and Panel can each fetch their content from a file the first time it opens (`source`).

</details>

<details>
<summary>Include, Code, Markdown or Embed:  a file from this site, shown three ways, or a frame from another</summary>

- **Include**, **Code** and **Markdown** show text from inside the element, or from a file on the same site
  (`source`).
  - `load` says when to fetch the file:  at once, when the browser is idle, or once it's scrolled into view.
  - Another site's URL is refused, and so is any page opened from disk (`file://`).
  - `save()` writes an edit back, once the page has registered somewhere to save it
    ([README-runtime.md](README-runtime.md)).
- **Include** puts part of another page into this one (`selector`, a CSS selector), in a shadow root of its own;
  `page-styles` puts it in the light DOM instead, so the page's stylesheets reach it.
- **Code** colours source by language with highlight.js, and with any language the page registers
  (`UI.code.register()`).
- **Markdown** renders GitHub-flavoured markdown, and `editable` gives it Write and Preview tabs.
  It keeps raw HTML as written:  set `sanitized` for text you didn't write.
- **Embed** frames another site:  a YouTube or Vimeo video by its id, or any `http(s)` URL,
  behind a placeholder until someone clicks it.
  - A video file of your own is **Video** instead (below).

</details>

<details>
<summary>Stack, Grid or Table:  a row or column of anything, sixteen columns, or rows of data</summary>

- **Stack** lays its children out in a column, or with `direction="horizontal"` a row that can `wrap`.
  - `spacing` is the room between them, `none` to `xl`;  `align` lines them up across it, `justify` along it.
  - It has no look of its own:  it's what `<div style="display: flex">` was for.
  - One on the left, one on the right:  `<ui-stack direction="horizontal" justify="between">`.
- **Grid** is Fomantic's 16-column grid of `<ui-row>`s and `<ui-column>`s, for a page's layout.
- **Table** is for data:  a native `<table>` inside it, or its own `<ui-row>`s of `<ui-cell>`s.
  - The same `<ui-row>` is a grid row in a grid, and a table row in a table:  its parent decides.
  - A cell covers columns with `span`, never rows.

</details>

<details>
<summary>Video, Audio or Embed:  a file of your own, a sound, or another site's player</summary>

- **Video** plays a file from your site in the browser's own player:
  `src`, `poster`, `captions` (a `.vtt` file), `ratio`;  `controls="false"` hides the controls.
- **Audio** is the same player for a sound.
  Without `controls` it shows nothing, so a page can play a sound with `play()`, from a button's click.
- Both send `ui-play`, `ui-pause` and `ui-ended`, and take `autoplay`, `muted` and `loop`.
  A browser plays on its own only when `muted`, or once the reader has clicked.
- **Embed** frames YouTube, Vimeo or another site, behind a placeholder until it's clicked.

</details>

## The catalogue

Every family, by group, A-Z inside each.

<!-- components:start -->

100 families, 153 tags;  0 families in progress.

### Elements

The basic pieces of a page.

| Picture | Family | Tags | What it is | Also called |
| --- | --- | --- | --- | --- |
| <img src="docs/images/components/ui-button.png" alt="Button, its first example" width="108" height="52"> | [Button](../app/spaces/@spell/guides/SpellUI/Button/Usage.spell) | `<ui-button>` `<ui-buttons>` `<ui-or>` | A button indicates a possible action. | btn, action, submit, link button |
|  | [Container](../app/spaces/@spell/guides/SpellUI/Container/Usage.spell) | `<ui-container>` | A container limits content to a maximum width. | wrapper, page width, content width |
|  | [Divider](../app/spaces/@spell/guides/SpellUI/Divider/Usage.spell) | `<ui-divider>` | A divider visually segments content into groups. | separator, hr, horizontal rule, rule |
| <img src="docs/images/components/ui-emoji.png" alt="Emoji, its first example" width="200" height="32"> | [Emoji](../app/spaces/@spell/guides/SpellUI/Emoji/Usage.spell) | `<ui-emoji>` | An emoji is a glyph used to represent something else. | emoticon, smiley, unicode emoji |
| <img src="docs/images/components/ui-flag.png" alt="Flag, its first example" width="87" height="25"> | [Flag](../app/spaces/@spell/guides/SpellUI/Flag/Usage.spell) | `<ui-flag>` | A flag is used to represent a political state. | country flag, country, locale flag |
| <img src="docs/images/components/ui-icon.png" alt="Icon, its first example" width="137" height="28"> | [Icon](../app/spaces/@spell/guides/SpellUI/Icon/Usage.spell) | `<ui-icon>` `<ui-icons>` | An icon is a glyph used to represent something else. | glyph, symbol, font awesome, svg icon |
|  | [Image](../app/spaces/@spell/guides/SpellUI/Image/Usage.spell) | `<ui-image>` `<ui-images>` | An image is a graphic representation of something. | picture, img, photo, avatar |
| <img src="docs/images/components/ui-input.png" alt="Input, its first example" width="200" height="50"> | [Input](../app/spaces/@spell/guides/SpellUI/Input/Usage.spell) | `<ui-input>` [`<ui-textarea>`](../app/spaces/@spell/guides/SpellUI/Textarea/Usage.spell) | An input is a field used to elicit a response from a person. | text field, text box, textbox, input field |
| <img src="docs/images/components/ui-label.png" alt="Label, its first example" width="77" height="42"> | [Label](../app/spaces/@spell/guides/SpellUI/Label/Usage.spell) | `<ui-label>` `<ui-labels>` | A label displays content classification. | badge, chip, tag, pill |
| <img src="docs/images/components/ui-list.png" alt="List, its first example" width="73" height="78"> | [List](../app/spaces/@spell/guides/SpellUI/List/Usage.spell) | `<ui-list>` | A list groups related content. | ul, ol, bullet list, list view |
| <img src="docs/images/components/ui-loader.png" alt="Loader, its first example" width="200" height="34"> | [Loader](../app/spaces/@spell/guides/SpellUI/Loader/Usage.spell) | `<ui-loader>` | A loader tells people to wait for an activity to complete. | spinner, loading indicator, busy, throbber |
| <img src="docs/images/components/ui-placeholder.png" alt="Placeholder, its first example" width="200" height="70"> | [Placeholder](../app/spaces/@spell/guides/SpellUI/Placeholder/Usage.spell) | `<ui-placeholder>` `<ui-placeholder-header>` `<ui-placeholder-image>` `<ui-placeholder-line>` `<ui-placeholder-paragraph>` | A placeholder is used to reserve space for content that soon will appear in a layout. | skeleton, shimmer, ghost, loading placeholder |
|  | [Rail](../app/spaces/@spell/guides/SpellUI/Rail/Usage.spell) | `<ui-rail>` | A rail is used to show accompanying content outside the boundaries of the main view of a site. | side rail, aside, gutter, margin column |
|  | [Reveal](../app/spaces/@spell/guides/SpellUI/Reveal/Usage.spell) | `<ui-reveal>` | A reveal displays additional content in place of previous content when activated. | hover reveal, flip, slide reveal, overlay image |
|  | [Segment](../app/spaces/@spell/guides/SpellUI/Segment/Usage.spell) | `<ui-segment>` `<ui-segments>` | A segment is used to create a grouping of related content. | panel, box, section, well |
| <img src="docs/images/components/ui-step.png" alt="Step, its first example" width="142" height="68"> | [Step](../app/spaces/@spell/guides/SpellUI/Step/Usage.spell) | `<ui-step>` `<ui-steps>` | One step of a set of steps. | wizard step, stage |
| <img src="docs/images/components/ui-text.png" alt="Text, its first example" width="190" height="96"> | [Text](../app/spaces/@spell/guides/SpellUI/Text/Usage.spell) | `<ui-text>` `<ui-link>` | A text is used to style some inline text with a simple color, or to hold a paragraph. | span, inline text, colored text, label text |
|  | [Video](../app/spaces/@spell/guides/SpellUI/Video/Usage.spell) | `<ui-video>` [`<ui-audio>`](../app/spaces/@spell/guides/SpellUI/Audio/Usage.spell) | A video plays a video file in the browser's own player. | video, movie, clip, player |

### Collections

Pieces made of several kinds of part.

| Picture | Family | Tags | What it is | Also called |
| --- | --- | --- | --- | --- |
| <img src="docs/images/components/ui-breadcrumbs.png" alt="Breadcrumb, its first example" width="179" height="28"> | [Breadcrumb](../app/spaces/@spell/guides/SpellUI/Breadcrumb/Usage.spell) | `<ui-breadcrumbs>` `<ui-breadcrumb>` | A breadcrumb is used to show hierarchy between content. | crumbs, path, trail, location |
| <img src="docs/images/components/ui-form.png" alt="Form, its first example" width="200" height="78"> | [Form](../app/spaces/@spell/guides/SpellUI/Form/Usage.spell) | `<ui-form>` `<ui-field>` `<ui-fields>` `<ui-repeat>` | A form displays a set of related input fields in a structured way. | form layout, fieldset, validation |
|  | [Grid](../app/spaces/@spell/guides/SpellUI/Grid/Usage.spell) | `<ui-grid>` `<ui-column>` `<ui-row>` | A grid is used to harmonize negative space in a layout. | columns, row, flex grid, layout grid |
| <img src="docs/images/components/ui-menu.png" alt="Menu, its first example" width="200" height="18"> | [Menu](../app/spaces/@spell/guides/SpellUI/Menu/Usage.spell) | `<ui-menu>` `<ui-submenu>` | A menu displays grouped navigation actions. | navbar, nav, tabs bar, toolbar |
| <img src="docs/images/components/ui-message.png" alt="Message, its first example" width="200" height="36"> | [Message](../app/spaces/@spell/guides/SpellUI/Message/Usage.spell) | `<ui-message>` | A message displays information that explains nearby content. | alert, callout, notice, banner |
| <img src="docs/images/components/ui-property-editor.png" alt="Property Editor, its first example" width="95" height="96"> | [Property Editor](../app/spaces/@spell/guides/SpellUI/PropertyEditor/Usage.spell) | `<ui-property-editor>` `<ui-property>` `<ui-property-group>` | A property editor draws a form from a schema:  one field per property, in folding groups, for one thing or many. | inspector, property sheet, properties panel, settings form |
| <img src="docs/images/components/ui-table.png" alt="Table, its first example" width="200" height="65"> | [Table](../app/spaces/@spell/guides/SpellUI/Table/Usage.spell) | `<ui-table>` `<ui-cell>` | A table displays a collection of data grouped into rows. | data table, data grid, grid, spreadsheet |
|  | [Terms](../app/spaces/@spell/guides/SpellUI/Terms/Usage.spell) | `<ui-terms>` `<ui-term>` | Terms list facts as a label and a value each, lined up:  Suit hearts, Rank queen. | dl, definition list, description list, key value list |
|  | [Toolbar](../app/spaces/@spell/guides/SpellUI/Toolbar/Usage.spell) | `<ui-toolbar>` | A toolbar is a horizontal menu whose items scroll sideways when they don't fit, with a button at each end while there's more to see that way;  `shrinkable`, it fits their titles to its width instead.  It takes every `<ui-menu>` attribute. | toolbar, tool bar, scrolling tabs, overflow menu |

### Views

Ways to present a kind of content.

| Picture | Family | Tags | What it is | Also called |
| --- | --- | --- | --- | --- |
|  | [Advertisement](../app/spaces/@spell/guides/SpellUI/Advertisement/Usage.spell) | `<ui-ad>` | An ad displays third-party promotional content. | advertisement, banner ad, ad slot |
| <img src="docs/images/components/ui-card.png" alt="Card, its first example" width="61" height="96"> | [Card](../app/spaces/@spell/guides/SpellUI/Card/Usage.spell) | `<ui-card>` `<ui-cards>` | A card displays site content in a manner similar to a playing card. | tile, panel, profile card |
|  | [Chart](../app/spaces/@spell/guides/SpellUI/Chart/Usage.spell) | `<ui-chart>` | A chart draws rows of data as bars, lines, dots or areas, from a short description in a script inside it:  Observable Plot's, as JSON, with a few words of Spell's own (totals, running averages, a right-hand axis, format words like "money", and a chart picked for you);  or a Plotly figure, as Python writes it;  or a d3 module of your own.  Its rows come from the description, a CSV or JSON file, or a script. | chart, graph, plot, bar chart |
| <img src="docs/images/components/ui-comment.png" alt="Comment, its first example" width="115" height="96"> | [Comment](../app/spaces/@spell/guides/SpellUI/Comment/Usage.spell) | `<ui-comment>` `<ui-comments>` | One comment:  who wrote it, when, what, and the replies to it. | reply, post, message |
|  | [Diagram](../app/spaces/@spell/guides/SpellUI/Diagram/Usage.spell) | `<ui-diagram>` `<ui-diagram-node>` | A diagram draws boxes in columns and the links between them, solid for what a box contains and dashed for what it refers to.  Drag a box to move it. | graph, node graph, network diagram, boxes and lines |
| <img src="docs/images/components/ui-feed.png" alt="Feed, its first example" width="96" height="96"> | [Feed](../app/spaces/@spell/guides/SpellUI/Feed/Usage.spell) | `<ui-feed>` `<ui-event>` | A feed presents people's activity chronologically. | activity feed, timeline, news feed, activity stream |
|  | [Graph](../app/spaces/@spell/guides/SpellUI/Graph/Usage.spell) | `<ui-graph>` | A graph draws nodes joined by edges, laid out left to right.  A node may hold a graph of its own, opened in place, in a modal, or in its stead. | graph, node graph, network diagram, flow chart |
|  | [Item](../app/spaces/@spell/guides/SpellUI/Item/Usage.spell) | `<ui-item>` | An item of a dropdown, list, menu or Items view. | list item, media object, row |
| <img src="docs/images/components/ui-items.png" alt="Items, its first example" width="144" height="96"> | [Items](../app/spaces/@spell/guides/SpellUI/Items/Usage.spell) | `<ui-items>` | A group of items:  site content, each an image beside its header, meta, description and extra. | item list, media list, product list, results |
|  | [Mermaid diagram](../app/spaces/@spell/guides/SpellUI/MermaidDiagram/Usage.spell) | `<ui-mermaid-diagram>` | A Mermaid diagram draws a flowchart, a sequence, a timeline or any other kind of diagram Mermaid knows, from the element's own text or a file on this site. | mermaid, diagram, flowchart, chart |
| <img src="docs/images/components/ui-statistic.png" alt="Statistic, its first example" width="175" height="80"> | [Statistic](../app/spaces/@spell/guides/SpellUI/Statistic/Usage.spell) | `<ui-statistic>` `<ui-statistics>` | A statistic emphasizes the current value of an attribute. | stat, kpi, metric, counter |
| <img src="docs/images/components/ui-tree-diagram.png" alt="Tree diagram, its first example" width="167" height="96"> | [Tree diagram](../app/spaces/@spell/guides/SpellUI/TreeDiagram/Usage.spell) | `<ui-tree-diagram>` `<ui-tree-node>` | A tree diagram draws a tree:  a box for each node, a line to each of its children.  Write it as nested tags or as JSON. | tree, tree chart, hierarchy, hierarchy diagram |

### Modules

Elements with behaviour:  they open, pick, move.

| Picture | Family | Tags | What it is | Also called |
| --- | --- | --- | --- | --- |
| <img src="docs/images/components/ui-accordion.png" alt="Accordion, its first example" width="200" height="52"> | [Accordion](../app/spaces/@spell/guides/SpellUI/Accordion/Usage.spell) | `<ui-accordion>` | An accordion lets people show and hide sections of content. | collapse, collapsible, disclosure, expander |
|  | [Calendar](../app/spaces/@spell/guides/SpellUI/Calendar/Usage.spell) | `<ui-calendar>` | A calendar lets a person pick a date, a time, or both. | date picker, datepicker, time picker, datetime |
| <img src="docs/images/components/ui-checkbox.png" alt="Checkbox, its first example" width="200" height="30"> | [Checkbox](../app/spaces/@spell/guides/SpellUI/Checkbox/Usage.spell) | `<ui-checkbox>` [`<ui-radio>`](../app/spaces/@spell/guides/SpellUI/Radio/Usage.spell) | A checkbox lets people choose a value from a small set of options, often on or off. | check box, toggle, switch, tick box |
|  | [Components](../app/spaces/@spell/guides/SpellUI/Components/Usage.spell) | `<ui-components>` | Components name a pack of another package's elements, which the root around them loads on demand, once per page. | component pack, plugin, extension, custom elements |
|  | [Dial](../app/spaces/@spell/guides/SpellUI/Dial/Usage.spell) | `<ui-dial>` | A dial lets people pick a number by turning it, with its value in the middle and its label under it. | knob, rotary knob, radial slider, circular slider |
|  | [Dimmer](../app/spaces/@spell/guides/SpellUI/Dimmer/Usage.spell) | `<ui-dimmer>` | A dimmer hides distractions to focus attention on particular content. | overlay, backdrop, scrim, mask |
| <img src="docs/images/components/ui-dropdown.png" alt="Dropdown, its first example" width="64" height="26"> | [Dropdown](../app/spaces/@spell/guides/SpellUI/Dropdown/Usage.spell) | `<ui-dropdown>` | A dropdown lets people choose a value from a series of options. | select, combobox, picker, autocomplete |
| <img src="docs/images/components/ui-embed.png" alt="Embed, its first example" width="171" height="96"> | [Embed](../app/spaces/@spell/guides/SpellUI/Embed/Usage.spell) | `<ui-embed>` | An embed displays content from other websites, like YouTube videos, loaded only when asked for. | iframe, video, youtube, vimeo |
|  | [Flyout](../app/spaces/@spell/guides/SpellUI/Flyout/Usage.spell) | `<ui-flyout>` | A flyout is a modal that slides in from a side of the page. | drawer, sheet, side panel, off canvas |
| <img src="docs/images/components/ui-include.png" alt="Include, its first example" width="200" height="40"> | [Include](../app/spaces/@spell/guides/SpellUI/Include/Usage.spell) | `<ui-include>` | An include shows part of another page from this site in this one, loaded at once, when idle or when scrolled into view. | island, partial, fragment, server-side include |
|  | [JSON data](../app/spaces/@spell/guides/SpellUI/Json/Usage.spell) | `<ui-json>` | JSON data holds data in a page, as its text or from a file with `source`, and shows it as an outline whose objects and arrays open and close.  `value` is its data, parsed, or any object a script sets, shown as it is;  an element it sits inside may read it. | data, data island, json script, application/json |
|  | [Modal](../app/spaces/@spell/guides/SpellUI/Modal/Usage.spell) | `<ui-modal>` | A modal displays content that temporarily blocks interactions with the main view of a site. | dialog, popup window, lightbox, confirm |
| <img src="docs/images/components/ui-nag.png" alt="Nag, its first example" width="200" height="18"> | [Nag](../app/spaces/@spell/guides/SpellUI/Nag/Usage.spell) | `<ui-nag>` | A nag is a persistent message that stays until dismissed, and can remember the dismissal. | banner, cookie notice, announcement bar, sticky banner |
|  | [Popup](../app/spaces/@spell/guides/SpellUI/Popup/Usage.spell) | `<ui-popup>` | A popup displays additional information on top of a page. | tooltip, popover, hint, hover card |
| <img src="docs/images/components/ui-progress.png" alt="Progress, its first example" width="200" height="12"> | [Progress](../app/spaces/@spell/guides/SpellUI/Progress/Usage.spell) | `<ui-progress>` | A progress bar shows the progression of a task. | progress bar, meter, percent bar, upload progress |
|  | [Rating](../app/spaces/@spell/guides/SpellUI/Rating/Usage.spell) | `<ui-rating>` | A rating indicates people's interest in content. | stars, star rating, score, review stars |
| <img src="docs/images/components/ui-search.png" alt="Search, its first example" width="200" height="45"> | [Search](../app/spaces/@spell/guides/SpellUI/Search/Usage.spell) | `<ui-search>` | A search module lets people query for results from a selection of data. | autocomplete, typeahead, search box, combobox |
| <img src="docs/images/components/ui-select.png" alt="Select, its first example" width="200" height="48"> | [Select](../app/spaces/@spell/guides/SpellUI/Select/Usage.spell) | `<ui-select>` | A select lets people choose one or more values from a native list of options. | select box, native select, picker, option list |
| <img src="docs/images/components/ui-shape.png" alt="Shape, its first example" width="200" height="88"> | [Shape](../app/spaces/@spell/guides/SpellUI/Shape/Usage.spell) | `<ui-shape>` `<ui-side>` | A shape is a three dimensional object displayed on a two dimensional plane. | 3d flip, cube, flip card, carousel |
|  | [Sidebar](../app/spaces/@spell/guides/SpellUI/Sidebar/Usage.spell) | `<ui-sidebar>` `<ui-pushable>` `<ui-pusher>` | A sidebar hides additional content beside a page. | drawer, off canvas, side menu, nav drawer |
|  | [Slider](../app/spaces/@spell/guides/SpellUI/Slider/Usage.spell) | `<ui-slider>` | A slider lets people select values within a range. | range, range slider, volume, scrubber |
|  | [Sticky](../app/spaces/@spell/guides/SpellUI/Sticky/Usage.spell) | `<ui-sticky>` | Sticky content stays fixed to the viewport while its container is on screen. | affix, pinned, fixed header, sticky header |
|  | [Tab](../app/spaces/@spell/guides/SpellUI/Tab/Usage.spell) | `<ui-tab>` `<ui-tabs>` | A tab pane:  the content shown while its tab is selected. | tab panel, pane |
|  | [Toast](../app/spaces/@spell/guides/SpellUI/Toast/Usage.spell) | `<ui-toast>` | A toast gives people a short, non-blocking notification. | snackbar, notification, growl, flash message |
|  | [Tour](../app/spaces/@spell/guides/SpellUI/Tour/Usage.spell) | `<ui-tour>` `<ui-tour-step>` | A tour leads someone through a feature one numbered step at a time, pointing at what each step is about. | quick tour, product tour, walkthrough, guided tour |
| <img src="docs/images/components/ui-transition.png" alt="Transition, its first example" width="62" height="96"> | [Transition](../app/spaces/@spell/guides/SpellUI/Transition/Usage.spell) | `<ui-transition>` | A transition is an animation used to show or hide content, or to draw attention to it. | animate, fade, slide, motion |
|  | [Visibility](../app/spaces/@spell/guides/SpellUI/Visibility/Usage.spell) | `<ui-visibility>` | Visibility provides a set of callbacks for when content appears in the viewport. | scroll spy, in view, intersection, lazy load |

### The generic content parts

One set of parts for every owner:  each styles itself by what it's in, a card, an item, a comment ...

| Picture | Family | Tags | What it is | Also called |
| --- | --- | --- | --- | --- |
| <img src="docs/images/components/ui-parts.png" alt="Content parts, its first example" width="115" height="96"> | [Content parts](../app/spaces/@spell/guides/SpellUI/ContentParts/Usage.spell) | `<ui-header>` [`<ui-actions>`](../app/spaces/@spell/guides/SpellUI/Actions/Usage.spell) [`<ui-author>`](../app/spaces/@spell/guides/SpellUI/Author/Usage.spell) [`<ui-avatar>`](../app/spaces/@spell/guides/SpellUI/Avatar/Usage.spell) [`<ui-content>`](../app/spaces/@spell/guides/SpellUI/Content/Usage.spell) [`<ui-date>`](../app/spaces/@spell/guides/SpellUI/Date/Usage.spell) [`<ui-description>`](../app/spaces/@spell/guides/SpellUI/Description/Usage.spell) [`<ui-detail>`](../app/spaces/@spell/guides/SpellUI/Detail/Usage.spell) [`<ui-extra>`](../app/spaces/@spell/guides/SpellUI/Extra/Usage.spell) [`<ui-meta>`](../app/spaces/@spell/guides/SpellUI/Meta/Usage.spell) [`<ui-summary>`](../app/spaces/@spell/guides/SpellUI/Summary/Usage.spell) [`<ui-title>`](../app/spaces/@spell/guides/SpellUI/Title/Usage.spell) [`<ui-value>`](../app/spaces/@spell/guides/SpellUI/Value/Usage.spell) | A header provides a short summary of content. | heading, title, h1, headline |

### Spell UI's own

Elements with no Fomantic counterpart.

| Picture | Family | Tags | What it is | Also called |
| --- | --- | --- | --- | --- |
|  | [Action](../app/spaces/@spell/guides/SpellUI/Action/Usage.spell) | `<ui-action>` | A menu item or toolbar button drawn from an action:  its title, icon and shortcut keys. | action, command, menu item, toolbar button |
|  | [App menu](../app/spaces/@spell/guides/SpellUI/AppMenu/Usage.spell) | `<ui-app-menu>` | An app menu is an app's top bar, joined to the top of its window or page:  a start section (a menu or sidebar button, then a title or breadcrumb), a middle that stays on the bar's centre, and an end section for buttons.  It takes every `<ui-menu>` attribute. | app bar, top bar, title bar, header bar |
|  | [Chip grid](../app/spaces/@spell/guides/SpellUI/ChipGrid/Usage.spell) | `<ui-chip-grid>` | A chip grid lines up the parts of the chips inside it in even columns, each as wide as its widest text. | aligned chips, pill grid, badge columns, tag columns |
| <img src="docs/images/components/ui-code.png" alt="Code, its first example" width="200" height="17"> | [Code](../app/spaces/@spell/guides/SpellUI/Code/Usage.spell) | `<ui-code>` | Code shows a block of source code coloured by its language, from the element's own text or a file on this site. | code block, syntax highlighting, highlighter, pre |
|  | [Device](../app/spaces/@spell/guides/SpellUI/Device/Usage.spell) | `<ui-device>` | A device draws a phone, tablet or desktop round what it holds, at that device's screen size, with buttons in its thick bottom edge. | device frame, phone frame, mockup, device mockup |
|  | [Dimension](../app/spaces/@spell/guides/SpellUI/Dimension/Usage.spell) | `<ui-dimension>` | A dimension shows one measure in the reader's own units:  5 ft 8 in in the US, 172 cm elsewhere. | measure, measurement, unit, number with units |
|  | [Example](../app/spaces/@spell/guides/SpellUI/Example/Usage.spell) | `<ui-example>` | An example shows its own markup live, under a heading and description, with the same markup as code a button shows and hides. | example, demo, live example, code sample |
|  | [Icon Browser](../app/spaces/@spell/guides/SpellUI/IconBrowser/Usage.spell) | `<ui-icon-browser>` | An icon browser shows every icon of a pack, to search through:  clicking one copies the name that draws it. | icon gallery, icon list, icon finder, glyph browser |
|  | [Icon Picker](../app/spaces/@spell/guides/SpellUI/IconPicker/Usage.spell) | `<ui-icon-picker>` | An icon picker lets people choose an icon by searching for it and clicking its glyph. | icon chooser, icon selector, glyph picker, symbol picker |
|  | [Keys](../app/spaces/@spell/guides/SpellUI/Keys/Usage.spell) | `<ui-keys>` | Keys show a keyboard shortcut as key caps, the way the reader's own keyboard writes it. | kbd, keyboard shortcut, key caps, hotkey |
| <img src="docs/images/components/ui-markdown.png" alt="Markdown, its first example" width="131" height="96"> | [Markdown](../app/spaces/@spell/guides/SpellUI/Markdown/Usage.spell) | `<ui-markdown>` | Markdown renders GitHub-flavoured markdown -- tables, task lists, code blocks -- from the element's own text or a file on this site. | markdown, md, gfm, readme |
|  | [Page](../app/spaces/@spell/guides/SpellUI/Page/Usage.spell) | `<ui-page>` | A page frames a whole window:  a header, navigation, the main content, a side column and a footer, each a landmark screen readers jump between.  It's a root too:  it loads the components inside it. | page, app shell, body, layout |
|  | [Page layout](../app/spaces/@spell/guides/SpellUI/PageLayout/Usage.spell) | `<ui-page-layout>` | A page layout puts what stays on screen around a page:  a menu across the top, a drawer of side navigation down the start, side bars either side of the page, and a footer.  An empty one takes no room.  Its own box, not the window:  below 40em of it, the drawer slides over the page. | app layout, app shell, site layout, page frame |
| <img src="docs/images/components/ui-panel.png" alt="Panel, its first example" width="169" height="96"> | [Panel](../app/spaces/@spell/guides/SpellUI/Panel/Usage.spell) | `<ui-panel>` | A panel is an inspector:  a tinted box of fields under a header band, with sub-head bands that open and close.  It takes every `<ui-section>` attribute. | inspector, property panel, properties, settings panel |
|  | [Quote](../app/spaces/@spell/guides/SpellUI/Quote/Usage.spell) | `<ui-quote>` | A quote holds someone else's words:  a block of its own, or a few words inside a sentence. | blockquote, quotation, q, pull quote |
| <img src="docs/images/components/ui-root.png" alt="Root, its first example" width="200" height="51"> | [Root](../app/spaces/@spell/guides/SpellUI/Root/Usage.spell) | `<ui-root>` | A root loads the components inside it on demand, sets their theme and size, and shows them once they're ready. | app shell, app root, provider, loader |
| <img src="docs/images/components/ui-section.png" alt="Section, its first example" width="200" height="21"> | [Section](../app/spaces/@spell/guides/SpellUI/Section/Usage.spell) | `<ui-section>` `<ui-sections>` | A section is a titled block of content that can close and keep its title in view. | section, panel, collapsible, disclosure |
|  | [Sides](../app/spaces/@spell/guides/SpellUI/Sides/Usage.spell) | `<ui-sides>` | Sides edit four lengths at once, top, left, right and bottom, as a margin or a padding:  a number box per side. | margin, padding, box model, spacing |
|  | [Site breadcrumbs](../app/spaces/@spell/guides/SpellUI/SiteBreadcrumbs/Usage.spell) | `<ui-site-breadcrumbs>` | Site breadcrumbs say where you are in a site:  the group, the pages above the page shown, then the page (Hardware › Systems), each page above a link. | breadcrumb trail, you are here, location, page path |
|  | [Site links](../app/spaces/@spell/guides/SpellUI/SiteLinks/Usage.spell) | `<ui-site-links>` | Site links are the page shown's own links, for an app menu's end:  the real page it stands for (its `live` link, Fomantic UI's original for Spell UI's pages), and a way to report a problem with it. | page links, page actions, report a bug, original page |
|  | [Site nav](../app/spaces/@spell/guides/SpellUI/SiteNav/Usage.spell) | `<ui-site-nav>` | A site nav lists a site's pages as a tree, the page shown marked;  a click goes to a page. | site navigation, side navigation, sidebar menu, nav menu |
|  | [Site nav button](../app/spaces/@spell/guides/SpellUI/SiteNavButton/Usage.spell) | `<ui-site-nav-button>` | A site nav button shows or hides the side navigation of the page layout around it:  its icons only and back on a wide page, slid in and out on a narrow one;  or one of its side bars (`toggles`).  It's an item, for an app menu. | side bar button, drawer button, hamburger, menu button |
|  | [Site tabs](../app/spaces/@spell/guides/SpellUI/SiteTabs/Usage.spell) | `<ui-site-tabs>` | Site tabs show the page's family as a row of tabs:  the parent page first, the page shown selected, each a link. | page tabs, section tabs, sub navigation, secondary navigation |
|  | [Space](../app/spaces/@spell/guides/SpellUI/Space/Usage.spell) | `<ui-space>` | A space is a gap between things.  Bare, it is a line break;  `inline`, a gap inside the line;  `fluid`, it takes the room left in its row or column.  It has no look of its own. | spacer, gap, line break, br |
|  | [Sparkline](../app/spaces/@spell/guides/SpellUI/Sparkline/Usage.spell) | `<ui-sparkline>` | A sparkline is a tiny chart the size of a word:  a line (or bars) showing how a list of numbers goes up and down, in a sentence or a table cell.  It takes the text's colour;  its last value is marked, and can mark the highest and lowest, and shade a normal range. | sparkline, tiny line chart, word-sized chart, inline chart |
|  | [Split Panel](../app/spaces/@spell/guides/SpellUI/SplitPanel/Usage.spell) | `<ui-split-panel>` | A split panel lays its children out side by side or one above the other, with bars to resize them. | split view, split pane, resizable panes, panes |
|  | [Stack](../app/spaces/@spell/guides/SpellUI/Stack/Usage.spell) | `<ui-stack>` | A stack lays its children out in a column, or a row that wraps, evenly spaced.  It has no look of its own. | stack, cluster, flex box, row |
|  | [Table of contents](../app/spaces/@spell/guides/SpellUI/TableOfContents/Usage.spell) | `<ui-toc>` | A table of contents lists the page's sections and examples as links, opens the one in view and follows the scroll.  Each section folds and opens by its chevron, and one button in its header opens or folds them all;  the viewer's folds are kept. | table of contents, on this page, page index, scrollspy |
|  | [Theme Editor](../app/spaces/@spell/guides/SpellUI/ThemeEditor/Usage.spell) | `<ui-theme-editor>` `<ui-color-chip>` `<ui-theme-token>` | A theme editor makes a theme from an existing one:  pick its colours, fonts and shapes, or set any token by hand, watch real pages follow in light and dark, then copy the theme file or keep it in the browser. | theme editor, theme builder, theme bench, theme creator |
|  | [Theme Menu](../app/spaces/@spell/guides/SpellUI/ThemeMenu/Usage.spell) | `<ui-theme-menu>` | A theme menu switches the page between light and dark, and picks its theme from Spell's own, and remembers both for the next page. | theme picker, theme switcher, dark mode toggle, colour scheme |
|  | [Tree](../app/spaces/@spell/guides/SpellUI/Tree/Usage.spell) | `<ui-tree>` `<ui-tree-item>` | A tree shows rows nested in rows, which open and close, and can be selected one or many at a time. | tree view, outline, hierarchy, file tree |
|  | [Uploader](../app/spaces/@spell/guides/SpellUI/Uploader/Usage.spell) | `<ui-uploader>` | An uploader takes files someone picks or drops on it, or whole folders, then posts them to its `destination`, or hands them to its `action`. | file upload, file uploader, upload, dropzone |
|  | [Zoom](../app/spaces/@spell/guides/SpellUI/Zoom/Usage.spell) | `<ui-zoom>` | A zoom shows something full size, over the page.  Round any content it shows it shrunk, within a width and height, and full size on a click;  with `src` it shows that image full size.  Escape, a click outside it or its close button close it. | lightbox, zoom, full size, image viewer |

<details>
<summary>The docs site's own elements:  7 families, never in the library</summary>

| Family | Tags | What it is | Also called |
| --- | --- | --- | --- |
| Docs api | `<ui-docs-api>` | An API reference lists a tag's attributes, properties, events, slots, parts, states and texts as tables, from the site's generated data;  for a function component, its props and where it's drawn;  for a family, its tags. | api reference, api table, props table, properties table |
| Docs index | `<ui-docs-index>` | A site index draws a card for each of a site's pages, grouped by the pages' tags, with a search field above them. | site index, site map, component index, table of contents |
| Docs inspector | `<ui-docs-inspector>` | An inspector shows another element's attributes, properties and custom states, live:  click the element, and watch them change. | inspector, element inspector, devtools, live properties |
| Docs nav | `<ui-docs-nav>` | A docs nav is a panel listing the site's pages and every component, A-Z or by topic, in folding groups, with search and favourites;  the current page is highlighted and scrolled into view. | sidebar, table of contents, toc, site nav |
| Docs search | `<ui-docs-search>` | A docs search is a field that finds sections of the page shown, components, attributes and every page's sections as you type, and jumps to the one you pick;  `/` or Cmd / Ctrl+K focuses it from anywhere. | site search, docs search, quick find, jump to |
| Docs theme bench | `<ui-docs-theme-bench>` | A theme bench shows the theme editor full width, previewing Spell's real pages side by side in the theme being made:  the editor, an epic page, Spell UI's docs and a notebook. | theme bench, theme workbench, look tuner, token tuner |
| Docs tokens | `<ui-docs-tokens>` | A token table lists the CSS custom properties of a component family, or of the whole foundation, with their defaults and a live swatch for each colour;  a playground adds inputs that restyle a live preview. | css variables, custom properties, design tokens, theme tokens |

</details>
<!-- components:end -->

## How a family is laid out

Every family folder holds the same files, each named for its component:
read one family, and you can find your way around all of them.

| File | What it is |
| --- | --- |
| `UI<Name>.tsx` | the component:  one class per tag (`UIButton.tsx`, `UIButtons.tsx`, `UIOr.tsx`), its state and its `render()` into the shadow root;  a family's own DOM element class, `DOM<Name>Element`, sits above it in the same file |
| `index.ts` | the family's barrel:  defines every tag (a side effect) and re-exports the classes;  also the family's entry, `spell-ui/ui-<name>` (`spell-ui/components/ui-<name>` inside the repos) |
| `UI<Name>.css` | its sheet, a port of Fomantic's `.less` and `.variables`, in layers |
| `UI<Name>.en.ts` | the VOCABULARY, one per tag:  every name the tag uses (attributes and their values, events, slots, parts, states, texts), plus `topics`, `aka` and `skeleton` |
| `UI<Name>.types.ts` | constants and types several of its files share |
| `UI<Name>.fallback.ts` | the plain-DOM stand-in shown if the render throws:  form controls only, nine families today |
| `examples/*.html` | Fomantic's examples in class grammar (`<div class="ui primary button">`), for the CSS tests and the site |
| `examples/elements/*.html` | the same examples as `ui-*` markup:  what the demo (`yarn dev`), the visual tests, the accessibility checks and the kitchen sink run |
| tests | at the same path under [`tests/components/`](tests/components/):  the component (axe passes on every element example), its sheet, its fallback, its static render;  speed, for Button and Dropdown |

### Adding a family, step by step

Seven steps, run from `spell/ui/`;  four of them have a test that fails until they're done.

1. Make the folder, `ui-<name>/` in [the components folder](src/components/), laid out like `ui-button/` (above).
2. Write one vocabulary per tag, `UI<Name>.en.ts`, with the two fields this page reads:
   - `topics`:  two or more ids from `ValueSets.topics`, how a newcomer looks for it.
     The Fomantic group among them (`elements`, `collections`, `views`, `modules`) is the group it files under here.
   - `aka`:  other libraries' and everyday names (`<ui-modal>` is also "dialog" and "lightbox"):
     the Also called column.
   - [The component definitions test](tests/components/ComponentDefinitions.test.ts) fails on a tag without them.
3. Make it a library entry:
   - `COMPONENTS` in [vite.config.ts](vite.config.ts)
   - in [package.json](package.json):  its barrel's own key in `exports` (`"./components/ui-<name>"`;
     [the package exports test](tests/tools/PackageExports.test.ts) fails without it);
     its short published name, `spell-ui/ui-<name>`, comes from `"spellPublish": { "exports" }` by itself
   - re-export it from [the package's entry](src/index.ts)
4. `yarn gen:root`:  the root's catalog of tag → family.
   [Its test](tests/components/ui-root/UIRoot.catalog.test.ts) fails while it's stale.
5. `yarn site:data`:  the docs site's data.
   [Its test](tests/tools/SiteDataBuilder.test.ts) fails while it's stale.
   - Add the family's facts to [the pages data](docs/__data/pages.json5).
6. `yarn site:new <tag>`:  its four pages in the Spell UI site, from the template
   ([README-site.md](README-site.md#writing-a-page--in-the-editor-as-spell) has today's catch).
   Then `yarn site:build` (its Kitchen Sink entry too), and `yarn site:check <tag>`.
7. `yarn readme:components`:  its row in the catalogue (below).

<details>
<summary>How an element is written, in more depth</summary>

- The two objects behind every tag (the DOM element and the component), the decorators and the lifecycle:
  the kit's element framework, [README/element.md](https://github.com/spell-app/spell/blob/main/README/element.md).
- What's under every element (the shared runtime, vocabularies, icons, styles):  [README-runtime.md](README-runtime.md).
- The rules for writing one (house style, imports, the lint guard):
  [AGENTS.md](AGENTS.md), "A family's files" and "Solid authoring".

</details>

## Written from the data

Nobody types these tables.
`yarn readme:components` writes them from the same data the docs site reads, between this page's markers,
and leaves the rest of the page alone.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif","fontSize":"15px","primaryColor":"#EFECFB","primaryBorderColor":"#6550CA","primaryTextColor":"#1A1C27","secondaryColor":"#F4F1E9","tertiaryColor":"#F7F6FC","lineColor":"#7F6FD6","textColor":"#7F6FD6","clusterBkg":"#F7F6FC","clusterBorder":"#B9B0E8","titleColor":"#1A1C27","edgeLabelBackground":"#F7F6FC","actorBkg":"#EFECFB","actorBorder":"#6550CA","actorTextColor":"#1A1C27","actorLineColor":"#9C90DE","signalColor":"#7F6FD6","signalTextColor":"#7F6FD6","labelBoxBkgColor":"#EFECFB","labelBoxBorderColor":"#6550CA","labelTextColor":"#1A1C27","loopTextColor":"#7F6FD6","noteBkgColor":"#F1E7D4","noteBorderColor":"#C9B48A","noteTextColor":"#1A1C27","activationBkgColor":"#DCD6F7","activationBorderColor":"#6550CA","sequenceNumberColor":"#FFFFFF"},"flowchart":{"curve":"basis","padding":12,"nodeSpacing":40,"rankSpacing":44}}}%%
flowchart LR
  vocab["every tag's vocabulary"] -->|yarn site:data| data["the site's data"]
  facts["the hand-kept page facts"] -->|yarn site:data| data
  data --> site["the docs site"]
  data -->|yarn readme:components| catalogue["this page"]
  site -->|shot headless| pictures["the pictures"]
  pictures --> catalogue
  %% the Spell look:  yarn mermaid:pretty
  classDef default fill:#EFECFB,stroke:#6550CA,stroke-width:1.5px,color:#1A1C27,rx:8px,ry:8px
  classDef data fill:#F1E7D4,stroke:#C9B48A,stroke-width:1.5px,color:#1A1C27,rx:2px,ry:2px
  class data data
```

_The pictures come from the site itself, so a row shows what its docs page draws._

The data is two files:  [`components.json5`](docs/__data/components.json5), which `yarn site:data` writes
from every vocabulary, and the hand-kept [`pages.json5`](docs/__data/pages.json5) beside it, with titles and status.
So rerun `yarn readme:components` after `yarn site:data`.
Nothing runs it for you:  `yarn readme:components --check` fails while this page is stale,
but no test or CI step calls it, so a new family's row waits for the recipe's last step.

The pictures are PNGs in [the components' images folder](docs/images/components/), one per family that has one.
- `yarn readme:components --shoot <docs site address> [family ...]` retakes them headless from the docs site:
  each family page's first example, trimmed.
  No family named:  every family that has a picture already.
- Delete a picture to drop it from the table;  name a family to add one.

<details>
<summary>Taking the pictures:  the command, as run for this page</summary>

The docs site must be served first, since the command doesn't start the page server
([README-site.md](README-site.md), "Viewing it").

```sh
cd ~/www/spell/ui
yarn readme:components --shoot http://localhost:4747/components/ui/
```

- One line per family, `thumbnail:  ui-button`;
  a family whose first example draws nothing says why and keeps its old picture.
- The pictures are light scheme, at the browser's normal size, in Playwright's Chromium.

</details>

## See also

- [README.md](README.md):  Spell UI's front page, with `<ui-root>`, how a page loads these families, and installing
- [README-frameworks.md](README-frameworks.md):  using any of these from React, Vue, Solid or plain JavaScript
- [README-site.md](README-site.md):  serving the docs site every Family link opens, and the tools that build it
- [README-runtime.md](README-runtime.md):  the vocabularies behind every row, and the runtime every element shares
- [README-themes.md](README-themes.md):  restyling a family through its tokens, or every family with a theme
