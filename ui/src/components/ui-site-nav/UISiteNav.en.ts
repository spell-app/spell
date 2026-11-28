/**
 * The English vocabulary of `<ui-site-nav>`:  every name the tag uses.
 * The shape is `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 */

import type { E } from "spell/ui/core"

/****************
 * ### `siteNavVocabulary`
 * The names of `<ui-site-nav>`:  a site's side navigation, its pages as a tree, the page shown marked.
 ****************/
export const siteNavVocabulary = {
  tag: "ui-site-nav",
  icon: "compass outline",
  topics: ["navigation", "lists"],
  aka: ["site navigation", "side navigation", "sidebar menu", "nav menu", "site map", "page tree"],
  noun: "site nav",
  partOfSpeech: "structure",
  description: "A site nav lists a site's pages as a tree, the page shown marked;  a click goes to a page.",
  skeleton: "4 line paragraph",
  attributes: [
    {
      name: "pages",
      group: "content",
      kind: "json",
      reflect: false,
      description:
        "The site's pages, nested as the navigation nests them:  `SiteNavPage[]`, each " +
        '`{ title, href, id?, pages? }`, e.g. `[{ "title": "Films", "href": "/films" }]`.  ' +
        "A page with no `href` only holds pages:  a click opens or closes it.  " +
        "Each may also say `icon`, `band` (`heading` or `subheading`:  a heading band over its pages;  `group`:  a " +
        "group's quiet label over them, with no arrow, open while the page shown is under it, a click going to its first " +
        "page;  its `icon` before its label, its pages a step in), `count`, " +
        "`badge` (a word after its title), `starred` (`true` or `false`:  a star to mark it a favourite), `open` " +
        "(open or closed, whatever the person did:  the page decides), `slot` (the name of a slot of this element " +
        "whose content shows inside it, after its pages) and `copyOf` (the `id` of the page it's a second copy of:  " +
        "marked as shown whenever that page is)."
    },
    {
      name: "current",
      group: "content",
      kind: "string",
      description:
        "Which page is shown:  its `href` or its `id`.  None:  the page whose `href` is the browser's address."
    },
    {
      name: "label",
      group: "content",
      kind: "string",
      description: 'What a screen reader calls the navigation.  None:  "Site".'
    },
    {
      name: "appearance",
      group: "appearance",
      kind: "valueOnly",
      values: ["nav"],
      description:
        '`nav`:  the docs site\'s look, its pages a tree with `appearance="nav"`:  taller rows, the page shown a ' +
        "rounded box in the primary colour, and `band` pages as heading bands."
    },
    {
      name: "groups",
      group: "appearance",
      kind: "enum",
      values: ["wells", "headings"],
      default: "wells",
      description:
        "How a group (`band` `group`) looks.  `wells` (the default):  an open group a slight inset well, its pages a " +
        "step in from its label, folding as the person opens and closes it.  `headings`:  a small heading over its " +
        "pages, always open, its pages in line with the rest, and a page's own pages beside a guide line."
    },
    {
      name: "collapsed",
      group: "appearance",
      kind: "keyOnly",
      description:
        "Only the icons, in one column:  each row's title its tooltip, a page with no icon its title's first letter, " +
        'a group with no icon a thin line, and a heading (`groups="headings"`) a gap.  The `collapsed-start` and ' +
        "`collapsed-end` slots show in place of `start` and `end`, when they have content.  " +
        "None:  the titles beside the icons."
    },
    {
      name: "view",
      group: "content",
      kind: "enum",
      values: ["name", "group"],
      description:
        "How the pages that carry `tags` are listed:  `name`, as the site lists them, or `group`, under a band per " +
        "tag (a page with two tags is under both).  The switch at its top sets it (`ui-changed`), shown only while two " +
        "or more of its top pages carry tags;  set in markup, it wins.  None:  the person's last pick (with " +
        "`remember`), else `group`."
    },
    {
      name: "remember",
      group: "behaviour",
      kind: "string",
      description:
        "Keep which pages are open, and the view picked, for each person, under this name, across reloads and visits.  " +
        "None:  only for as long as the page is open."
    }
  ],
  events: [
    {
      name: "ui-navigating",
      cancelable: true,
      detail: "{ href: string, page: { title: string, href?: string, id?: string }, originalEvent?: Event }",
      description:
        "A page was picked, and the browser is about to go there:  cancel it to show the page yourself " +
        "(a site that shows its pages without loading another)."
    },
    {
      name: "ui-opening",
      cancelable: true,
      detail: "{ page: { title: string, href?: string, id?: string }, open: boolean, originalEvent?: Event }",
      description: "A page's row is about to open:  cancel it to keep it closed."
    },
    {
      name: "ui-closing",
      cancelable: true,
      detail: "{ page: { title: string, href?: string, id?: string }, open: boolean, originalEvent?: Event }",
      description: "A page's row is about to close:  cancel it to keep it open."
    },
    {
      name: "ui-changed",
      detail: "{ view: 'name' | 'group', originalEvent?: Event }",
      description: "The person switched between listing the pages by name and by group."
    },
    {
      name: "ui-starred",
      detail: "{ page: { title: string, href?: string, id?: string }, starred: boolean, originalEvent?: Event }",
      description:
        "A page's star was clicked:  `starred` is what the person asked for.  The page decides, and hands the " +
        "nav its pages again with the new `starred`."
    }
  ],
  slots: [
    { name: "start", description: "Above its pages:  a logo, a picker." },
    {
      name: "end",
      description: "At its foot, below its pages, pushed to the bottom of the box it fills:  a row of buttons."
    },
    {
      name: "collapsed-start",
      description:
        "Shown in place of `start` while `collapsed`, when it has content:  the icon rail's head, a logo alone."
    },
    {
      name: "collapsed-end",
      description:
        "Shown in place of `end` while `collapsed`, when it has content:  the icon rail's foot, its buttons stacked."
    }
  ],
  parts: [
    { name: "nav", description: "The navigation landmark around the tree." },
    { name: "tree", description: "The `<ui-tree>` of pages." },
    { name: "start", description: "The box around the `start` slot." },
    { name: "end", description: "The box around the `end` slot, at its foot." },
    { name: "views", description: "The box at its top around the switch between by name and by group." }
  ],
  states: [
    { name: "collapsed", description: "`collapsed`:  only the icons." },
    { name: "headings", description: '`groups="headings"`:  its groups are headings.' },
    { name: "sortable", description: "Two or more of its top pages carry tags:  the switch between its views shows." }
  ],
  texts: [
    { key: "label", text: "Site", description: "What a screen reader calls the navigation, without `label`." },
    { key: "star", text: "Add {title} to favourites", description: "A page's star, not starred." },
    { key: "unstar", text: "Remove {title} from favourites", description: "A page's star, starred." },
    { key: "views", text: "List pages", description: "What a screen reader calls the switch between the views." },
    { key: "byName", text: "By name", description: "The button listing the pages as the site lists them." },
    { key: "byGroup", text: "By group", description: "The button listing the pages under a band per tag." }
  ]
} as const satisfies E.ComponentVocabulary
