/* GENERATED -- do not edit, run `yarn gen:root` (source:  every `UI<Name>.en.ts`) */

import type { RootCatalogEntry } from "./UIRoot.types"

/** Every component tag => what `<ui-root>` needs before its family loads. */
export const ROOT_CATALOG: Readonly<Record<string, RootCatalogEntry>> = {
  "ui-accordion": {
    folder: "ui-accordion",
    skeleton: {
      parts: [
        { shape: "line", length: "long" },
        { shape: "line", length: "long" },
        { shape: "line", length: "long" }
      ]
    },
    attributes: [
      "appearance",
      "fluid",
      "inverted",
      "padding",
      "tree",
      "exclusive",
      "collapsible",
      "open",
      "source",
      "selector"
    ]
  },
  "ui-action": {
    folder: "ui-action",
    skeleton: { display: "inline", width: "8em", height: "2.5em" },
    attributes: [
      "color",
      "position",
      "value",
      "label",
      "description",
      "icon",
      "image",
      "flag",
      "link",
      "target",
      "appearance",
      "disabled",
      "selected",
      "pressed",
      "padding",
      "kind",
      "closable",
      "action",
      "shortcut",
      "icon-only"
    ]
  },
  "ui-actions": { folder: "ui-parts", attributes: [] },
  "ui-ad": { folder: "ui-ad", skeleton: { width: "18em", height: "15em" }, attributes: ["unit", "align", "test"] },
  "ui-app-menu": {
    folder: "ui-app-menu",
    skeleton: { display: "inline", width: "24em", height: "2.5em" },
    attributes: [
      "size",
      "color",
      "appearance",
      "name",
      "value",
      "choose",
      "position",
      "direction",
      "pagination",
      "icon",
      "labeled",
      "fluid",
      "stackable",
      "centered",
      "wrapping",
      "wrap",
      "inverted",
      "padding",
      "attach-to",
      "fixed",
      "align",
      "equal",
      "items",
      "shrinkable",
      "ticks",
      "icon-column",
      "tabs",
      "interactive"
    ],
    formControl: true
  },
  "ui-audio": { folder: "ui-video", attributes: ["src", "autoplay", "muted", "loop", "controls"] },
  "ui-author": { folder: "ui-parts", attributes: ["link", "target"] },
  "ui-avatar": { folder: "ui-parts", attributes: ["src", "tooltip"] },
  "ui-breadcrumb": { folder: "ui-breadcrumbs", attributes: ["selected", "link", "target"] },
  "ui-breadcrumbs": {
    folder: "ui-breadcrumbs",
    skeleton: { parts: [{ shape: "line", length: "medium" }] },
    attributes: ["size", "inverted", "divider", "divider-icon"]
  },
  "ui-button": {
    folder: "ui-button",
    skeleton: { display: "inline", width: "6em", height: "2.5em" },
    attributes: [
      "size",
      "color",
      "appearance",
      "inverted",
      "toggle",
      "selected",
      "active-text",
      "inactive-text",
      "disabled",
      "loading",
      "fluid",
      "padding",
      "wrap",
      "ellipsis",
      "labeled",
      "reveal",
      "attach-to",
      "icon",
      "icon-position",
      "label",
      "badge",
      "type",
      "commandfor",
      "command",
      "link",
      "target",
      "download",
      "name",
      "value"
    ],
    formControl: true
  },
  "ui-buttons": {
    folder: "ui-button",
    attributes: [
      "size",
      "color",
      "appearance",
      "inverted",
      "icon",
      "labeled",
      "padding",
      "toggle",
      "direction",
      "fluid",
      "equal",
      "wrapping",
      "spacing",
      "stackable",
      "attach-to",
      "width"
    ]
  },
  "ui-calendar": {
    folder: "ui-calendar",
    skeleton: { display: "inline", width: "14em", height: "2.5em" },
    attributes: [
      "size",
      "color",
      "inverted",
      "padding",
      "fluid",
      "disabled",
      "open",
      "type",
      "inline",
      "position",
      "value",
      "name",
      "parameter",
      "required",
      "readonly",
      "placeholder",
      "min",
      "max",
      "initial-date",
      "first-day-of-week",
      "locale",
      "today",
      "disable-minute",
      "disable-month",
      "disable-year",
      "select-adjacent-days",
      "start-calendar",
      "end-calendar",
      "icon",
      "disabled-dates",
      "disabled-days-of-week"
    ],
    formControl: true
  },
  "ui-card": {
    folder: "ui-card",
    skeleton: {
      width: "18em",
      parts: [{ shape: "image", ratio: "square" }, { shape: "header" }, { shape: "paragraph", lines: 3 }]
    },
    attributes: [
      "size",
      "color",
      "background",
      "direction",
      "appearance",
      "fluid",
      "align",
      "inverted",
      "disabled",
      "loading",
      "selected",
      "link",
      "target",
      "heading",
      "meta",
      "description",
      "extra",
      "image",
      "alt"
    ]
  },
  "ui-cards": {
    folder: "ui-card",
    attributes: [
      "size",
      "color",
      "background",
      "columns",
      "layout",
      "doubling",
      "stackable",
      "stack-with",
      "align",
      "direction",
      "appearance",
      "inverted"
    ]
  },
  "ui-cell": {
    folder: "ui-table",
    attributes: ["header", "sort", "search", "columns", "rows", "align", "vertical-align"]
  },
  "ui-chart": {
    folder: "ui-chart",
    skeleton: { height: "25em" },
    attributes: [
      "engine",
      "source",
      "draw",
      "data",
      "spec",
      "render",
      "width",
      "height",
      "scheme",
      "table",
      "label",
      "description"
    ]
  },
  "ui-checkbox": {
    folder: "ui-checkbox",
    skeleton: { display: "inline", width: "6em", height: "1.25em" },
    attributes: [
      "size",
      "color",
      "appearance",
      "indeterminate",
      "padding",
      "invisible",
      "align",
      "disabled",
      "readonly",
      "inverted",
      "selected",
      "value",
      "name",
      "parameter",
      "required",
      "label",
      "off-value"
    ],
    formControl: true
  },
  "ui-chip-grid": { folder: "ui-chip-grid", attributes: ["parts", "texts", "max", "narrow"] },
  "ui-code": {
    folder: "ui-code",
    skeleton: { parts: [{ shape: "paragraph", lines: 5 }] },
    attributes: ["source", "load", "language", "line-numbers", "start", "wrap", "copy"]
  },
  "ui-color-chip": {
    folder: "ui-theme-editor",
    skeleton: { display: "inline", width: "1.4em", height: "1.4em" },
    attributes: ["color", "scheme", "label"]
  },
  "ui-column": {
    folder: "ui-grid",
    attributes: [
      "color",
      "width",
      "width-mobile",
      "width-tablet",
      "width-computer",
      "width-large",
      "width-widescreen",
      "attach-to",
      "centered",
      "stretched",
      "only",
      "align",
      "vertical-align"
    ]
  },
  "ui-comment": {
    folder: "ui-comment",
    skeleton: {
      parts: [
        { shape: "header", image: true },
        { shape: "paragraph", lines: 2 }
      ]
    },
    attributes: ["collapsed", "disabled"]
  },
  "ui-comments": {
    folder: "ui-comment",
    attributes: ["size", "threaded", "appearance", "inverted", "collapsed", "disabled"]
  },
  "ui-components": { folder: "ui-components", attributes: ["source"] },
  "ui-container": {
    folder: "ui-container",
    attributes: [
      "text",
      "fluid",
      "wide",
      "width",
      "size",
      "inverted",
      "padding",
      "columns",
      "grid",
      "spacing",
      "align",
      "scrolling",
      "resizable"
    ]
  },
  "ui-content": { folder: "ui-parts", attributes: ["image", "scrolling", "align", "markdown", "vertical-align"] },
  "ui-date": { folder: "ui-parts", attributes: ["datetime"] },
  "ui-description": { folder: "ui-parts", attributes: [] },
  "ui-detail": { folder: "ui-parts", attributes: ["link"] },
  "ui-device": {
    folder: "ui-device",
    skeleton: { width: "12em", height: "24em" },
    attributes: ["device", "orientation", "controls", "modal", "closedby"]
  },
  "ui-diagram": {
    folder: "ui-diagram",
    skeleton: { height: "14em" },
    attributes: ["spec", "columns", "remember", "fixed"]
  },
  "ui-diagram-node": { folder: "ui-diagram", attributes: ["name", "resizable"] },
  "ui-dial": {
    folder: "ui-dial",
    skeleton: { display: "inline", width: "10em", height: "11.5em" },
    attributes: [
      "label",
      "size",
      "color",
      "ticks",
      "unit",
      "disabled",
      "readonly",
      "min",
      "max",
      "step",
      "value",
      "name",
      "parameter",
      "required"
    ],
    formControl: true
  },
  "ui-dimension": {
    folder: "ui-dimension",
    skeleton: { display: "inline", width: "4em", height: "1em" },
    attributes: ["value", "dimension", "unit", "in"]
  },
  "ui-dimmer": {
    folder: "ui-dimmer",
    attributes: [
      "shade",
      "page",
      "inverted",
      "blurring",
      "appearance",
      "disabled",
      "vertical-align",
      "show-on",
      "closedby"
    ]
  },
  "ui-divider": {
    folder: "ui-divider",
    skeleton: { height: "0.25em" },
    attributes: [
      "size",
      "color",
      "direction",
      "spacer",
      "padding",
      "clearing",
      "section",
      "inverted",
      "appearance",
      "align",
      "icon"
    ]
  },
  "ui-docs-api": {
    folder: "ui-docs-api",
    skeleton: {
      parts: [
        { shape: "line", length: "short" },
        { shape: "paragraph", lines: 5 }
      ]
    },
    attributes: ["tag", "family", "only", "level"]
  },
  "ui-docs-index": { folder: "ui-docs-index", attributes: ["pages"] },
  "ui-docs-inspector": {
    folder: "ui-docs-inspector",
    skeleton: {
      parts: [
        { shape: "line", length: "short" },
        { shape: "paragraph", lines: 4 }
      ]
    },
    attributes: ["for", "all"]
  },
  "ui-docs-nav": {
    folder: "ui-docs-nav",
    skeleton: {
      width: "15em",
      parts: [
        { shape: "paragraph", lines: 3 },
        { shape: "paragraph", lines: 8 }
      ]
    },
    attributes: ["current", "base", "view", "size"]
  },
  "ui-docs-search": {
    folder: "ui-docs-search",
    skeleton: { width: "16em", height: "2.25em" },
    attributes: ["pages", "base", "page", "shortcuts", "placeholder", "size"]
  },
  "ui-docs-theme-bench": { folder: "ui-docs-theme-bench", skeleton: { height: "40em" }, attributes: [] },
  "ui-docs-tokens": {
    folder: "ui-docs-tokens",
    skeleton: {
      parts: [
        { shape: "line", length: "short" },
        { shape: "paragraph", lines: 5 }
      ]
    },
    attributes: ["family", "tag", "global", "groups", "tokens", "playground", "target", "caption", "level"]
  },
  "ui-dropdown": {
    folder: "ui-dropdown",
    skeleton: { display: "inline", width: "14em", height: "2.5em" },
    attributes: [
      "size",
      "color",
      "state",
      "selection",
      "search",
      "multiple",
      "inline",
      "floating",
      "button",
      "labeled",
      "padding",
      "fluid",
      "scrolling",
      "appearance",
      "clearable",
      "disabled",
      "loading",
      "readonly",
      "inverted",
      "limit",
      "resizable",
      "length",
      "open",
      "pointing",
      "columns",
      "direction",
      "icon",
      "placeholder",
      "value",
      "label",
      "name",
      "parameter",
      "required",
      "allow-additions",
      "min-characters",
      "max-selections",
      "no-results-text",
      "addition-text",
      "options"
    ],
    formControl: true
  },
  "ui-embed": {
    folder: "ui-embed",
    skeleton: { width: "28em", height: "15.75em" },
    attributes: [
      "source",
      "video-id",
      "url",
      "placeholder",
      "label",
      "alt",
      "icon",
      "aspect-ratio",
      "autoplay",
      "parameters",
      "active"
    ]
  },
  "ui-emoji": {
    folder: "ui-emoji",
    skeleton: { display: "inline", width: "1em", height: "1em" },
    attributes: ["size", "name", "label", "appearance", "disabled", "loading"]
  },
  "ui-event": { folder: "ui-feed", attributes: ["color", "icon", "image", "label", "appearance", "disabled"] },
  "ui-example": {
    folder: "ui-example",
    skeleton: { parts: [{ shape: "header" }, { shape: "paragraph", lines: 2 }] },
    attributes: ["heading", "description", "level", "code", "language", "bare", "variation"]
  },
  "ui-extra": { folder: "ui-parts", attributes: ["text"] },
  "ui-feed": {
    folder: "ui-feed",
    skeleton: {
      parts: [
        { shape: "header", image: true },
        { shape: "paragraph", lines: 2 }
      ]
    },
    attributes: ["size", "color", "connected", "ordered", "divided", "appearance", "inverted", "disabled"]
  },
  "ui-field": {
    folder: "ui-form",
    skeleton: { height: "4.5em" },
    attributes: [
      "label",
      "description",
      "unsaved",
      "hint",
      "output",
      "error",
      "state",
      "apply",
      "mixed",
      "rules",
      "inline",
      "required",
      "readonly",
      "disabled",
      "width"
    ]
  },
  "ui-fields": {
    folder: "ui-form",
    attributes: ["state", "inline", "grouped", "unstackable", "required", "disabled", "equal", "widths"]
  },
  "ui-flag": {
    folder: "ui-flag",
    skeleton: { display: "inline", width: "1.1em", height: "0.8em" },
    attributes: ["size", "country"]
  },
  "ui-flyout": {
    folder: "ui-flyout",
    attributes: [
      "position",
      "fullscreen",
      "inverted",
      "blurring",
      "modeless",
      "width",
      "closable",
      "closedby",
      "heading",
      "content"
    ]
  },
  "ui-form": {
    folder: "ui-form",
    attributes: [
      "fluid",
      "size",
      "state",
      "equal-width",
      "inverted",
      "loading",
      "disabled",
      "unstackable",
      "stack-with",
      "validate",
      "apply",
      "rules",
      "error-focus",
      "prevent-leaving",
      "value",
      "debug"
    ]
  },
  "ui-graph": {
    folder: "ui-graph",
    skeleton: { height: "16em" },
    attributes: ["graph", "child-view", "path", "arrange", "selected", "tooltip", "boundary"]
  },
  "ui-grid": {
    folder: "ui-grid",
    attributes: [
      "columns",
      "equal-width",
      "divided",
      "celled",
      "padding",
      "spacing",
      "centered",
      "stretched",
      "stackable",
      "doubling",
      "inverted",
      "only",
      "reversed",
      "stack-with",
      "align",
      "vertical-align"
    ]
  },
  "ui-header": {
    folder: "ui-parts",
    skeleton: { parts: [{ shape: "line", length: "medium" }] },
    attributes: [
      "level",
      "size",
      "color",
      "sub",
      "icon",
      "dividing",
      "block",
      "attach-to",
      "seamless",
      "align",
      "padding",
      "disabled",
      "inverted",
      "link"
    ]
  },
  "ui-icon": {
    folder: "ui-icon",
    skeleton: { display: "inline", width: "1em", height: "1em" },
    attributes: [
      "size",
      "color",
      "name",
      "label",
      "disabled",
      "inverted",
      "loading",
      "padding",
      "appearance",
      "flipped",
      "rotated",
      "corner"
    ]
  },
  "ui-icon-browser": {
    folder: "ui-icon-browser",
    skeleton: { height: "30em" },
    attributes: ["pack", "query", "address", "pick", "compact"]
  },
  "ui-icon-picker": {
    folder: "ui-icon-picker",
    skeleton: { display: "inline", width: "14em", height: "2.5em" },
    attributes: ["value", "name", "parameter", "placeholder", "size", "fluid", "disabled", "readonly", "required"],
    formControl: true
  },
  "ui-icons": {
    folder: "ui-icon",
    skeleton: { display: "inline", width: "1em", height: "1em" },
    attributes: ["size", "label", "disabled", "loading", "padding", "appearance", "inverted"]
  },
  "ui-image": {
    folder: "ui-image",
    skeleton: { width: "10em", parts: [{ shape: "image", ratio: "square" }] },
    attributes: [
      "size",
      "avatar",
      "appearance",
      "background",
      "align",
      "disabled",
      "fluid",
      "inline",
      "floated",
      "spacing",
      "vertical-align",
      "src",
      "caption",
      "alt",
      "width",
      "height",
      "aspect-ratio",
      "crop",
      "loading",
      "zoom",
      "link"
    ]
  },
  "ui-images": {
    folder: "ui-image",
    attributes: ["size", "avatar", "appearance", "align", "disabled", "fluid", "vertical-align"]
  },
  "ui-include": {
    folder: "ui-include",
    skeleton: { parts: [{ shape: "paragraph", lines: 4 }] },
    attributes: ["source", "load", "selector", "page-styles"]
  },
  "ui-input": {
    folder: "ui-input",
    skeleton: { display: "inline", width: "14em", height: "2.5em" },
    attributes: [
      "size",
      "color",
      "state",
      "appearance",
      "fluid",
      "compact",
      "loading",
      "disabled",
      "inverted",
      "readonly",
      "icon-position",
      "labeled",
      "action",
      "icon",
      "label",
      "type",
      "value",
      "name",
      "parameter",
      "placeholder",
      "required",
      "pattern",
      "min",
      "max",
      "step",
      "minlength",
      "maxlength",
      "multiple",
      "accept",
      "folder",
      "clearable",
      "shortcut",
      "autocomplete",
      "inputmode",
      "rules"
    ],
    formControl: true
  },
  "ui-item": {
    folder: "ui-item",
    attributes: [
      "color",
      "position",
      "value",
      "label",
      "description",
      "icon",
      "image",
      "flag",
      "link",
      "target",
      "appearance",
      "disabled",
      "selected",
      "pressed",
      "padding",
      "kind",
      "closable"
    ]
  },
  "ui-item-group": { folder: "ui-dropdown", attributes: [] },
  "ui-item-header": { folder: "ui-dropdown", attributes: [] },
  "ui-items": {
    folder: "ui-items",
    skeleton: {
      parts: [
        { shape: "header", image: true },
        { shape: "paragraph", lines: 3 }
      ]
    },
    attributes: ["size", "divided", "spacing", "appearance", "unstackable", "stack-with", "inverted", "disabled"]
  },
  "ui-json": {
    folder: "ui-json",
    skeleton: { parts: [{ shape: "paragraph", lines: 4 }] },
    attributes: ["source", "load", "value", "depth", "quotes", "editable", "editors"]
  },
  "ui-json-buttons": {
    folder: "ui-json",
    skeleton: { display: "inline", width: "4em", height: "2em" },
    attributes: ["for"]
  },
  "ui-keys": { folder: "ui-keys", attributes: ["shortcut", "platform"] },
  "ui-label": {
    folder: "ui-label",
    skeleton: { display: "inline", width: "4em", height: "1.8em" },
    attributes: [
      "size",
      "color",
      "image",
      "tag",
      "corner",
      "ribbon",
      "pointing",
      "floating",
      "appearance",
      "attach-to",
      "direction",
      "empty",
      "fluid",
      "align",
      "prompt",
      "selected",
      "disabled",
      "inverted",
      "icon",
      "detail",
      "removable",
      "link",
      "target"
    ]
  },
  "ui-labels": {
    folder: "ui-label",
    attributes: ["size", "color", "tag", "appearance", "direction", "image", "fluid", "align", "inverted", "disabled"]
  },
  "ui-link": { folder: "ui-text", attributes: ["size", "color", "inverted", "disabled"] },
  "ui-list": {
    folder: "ui-list",
    skeleton: { parts: [{ shape: "paragraph", lines: 3 }] },
    attributes: [
      "size",
      "bulleted",
      "ordered",
      "suffixed",
      "appearance",
      "selection",
      "hover",
      "direction",
      "divided",
      "celled",
      "spacing",
      "padding",
      "inverted",
      "vertical-align",
      "reorderable"
    ]
  },
  "ui-loader": {
    folder: "ui-loader",
    attributes: [
      "size",
      "color",
      "speed",
      "disabled",
      "text",
      "inline",
      "align",
      "indeterminate",
      "double",
      "elastic",
      "inverted"
    ]
  },
  "ui-markdown": {
    folder: "ui-markdown",
    skeleton: { parts: [{ shape: "header" }, { shape: "paragraph", lines: 4 }] },
    attributes: ["source", "load", "size", "breaks", "heading-offset", "skip-title", "editable", "sanitized"]
  },
  "ui-menu": {
    folder: "ui-menu",
    skeleton: { height: "3em" },
    attributes: [
      "size",
      "color",
      "appearance",
      "name",
      "value",
      "choose",
      "position",
      "direction",
      "pagination",
      "icon",
      "labeled",
      "fluid",
      "stackable",
      "centered",
      "wrapping",
      "wrap",
      "inverted",
      "padding",
      "attach-to",
      "fixed",
      "align",
      "equal",
      "items",
      "shrinkable",
      "ticks",
      "icon-column",
      "tabs",
      "interactive"
    ],
    formControl: true
  },
  "ui-mermaid-diagram": {
    folder: "ui-mermaid-diagram",
    skeleton: { height: "14em" },
    attributes: ["source", "load", "theme", "scheme", "look", "layout", "seed", "controls", "remember", "label"]
  },
  "ui-message": {
    folder: "ui-message",
    skeleton: { parts: [{ shape: "header" }, { shape: "line", length: "long" }] },
    attributes: [
      "size",
      "color",
      "state",
      "floating",
      "padding",
      "centered",
      "inverted",
      "attach-to",
      "align",
      "icon",
      "heading",
      "dismissible"
    ]
  },
  "ui-meta": { folder: "ui-parts", attributes: [] },
  "ui-modal": {
    folder: "ui-modal",
    attributes: [
      "size",
      "appearance",
      "inverted",
      "transparent",
      "fullscreen",
      "overlay",
      "scrolling",
      "vertical-align",
      "closable",
      "closedby",
      "heading",
      "content"
    ]
  },
  "ui-nag": {
    folder: "ui-nag",
    attributes: [
      "size",
      "color",
      "inverted",
      "fixed",
      "overlay",
      "bottom",
      "closable",
      "key",
      "value",
      "storage",
      "expires",
      "persistent",
      "display-time",
      "path",
      "domain",
      "secure",
      "samesite"
    ]
  },
  "ui-or": { folder: "ui-button", attributes: ["label"] },
  "ui-page": {
    folder: "ui-page",
    attributes: [
      "display",
      "loading",
      "timeout",
      "theme",
      "size",
      "stack-with",
      "app",
      "width",
      "height",
      "icons",
      "emoji",
      "defaults",
      "assets",
      "fixed",
      "pure"
    ]
  },
  "ui-page-layout": {
    folder: "ui-page-layout",
    skeleton: { width: "24em", parts: [{ shape: "paragraph", lines: 4 }] },
    attributes: ["drawer", "drawer-hides", "left", "right", "floating", "page-height"]
  },
  "ui-panel": {
    folder: "ui-panel",
    skeleton: { parts: [{ shape: "header" }, { shape: "paragraph" }] },
    attributes: [
      "label",
      "hint",
      "level",
      "parent",
      "icon",
      "badge",
      "description",
      "hide-empty",
      "collapsible",
      "open",
      "fold-icon",
      "badge-place",
      "sticky",
      "offset",
      "color",
      "size",
      "dividing",
      "block",
      "appearance",
      "padding",
      "attach-to",
      "scrolling",
      "height",
      "align",
      "inverted",
      "loading",
      "disabled",
      "source",
      "selector",
      "closable",
      "close-label"
    ]
  },
  "ui-placeholder": { folder: "ui-placeholder", attributes: ["fluid", "inverted"] },
  "ui-placeholder-header": { folder: "ui-placeholder", attributes: ["image"] },
  "ui-placeholder-image": { folder: "ui-placeholder", attributes: ["square", "rectangular"] },
  "ui-placeholder-line": { folder: "ui-placeholder", attributes: ["length"] },
  "ui-placeholder-paragraph": { folder: "ui-placeholder", attributes: [] },
  "ui-popup": {
    folder: "ui-popup",
    attributes: [
      "size",
      "color",
      "appearance",
      "fixed",
      "flowing",
      "fluid",
      "inverted",
      "loading",
      "wide",
      "position",
      "open-on",
      "for",
      "heading",
      "label",
      "hoverable",
      "show-delay",
      "hide-delay",
      "target",
      "at"
    ]
  },
  "ui-progress": {
    folder: "ui-progress",
    skeleton: { height: "2em" },
    attributes: [
      "size",
      "color",
      "state",
      "speed",
      "active",
      "appearance",
      "disabled",
      "indicating",
      "inverted",
      "align",
      "indeterminate",
      "attach-to",
      "value",
      "total",
      "percent",
      "precision",
      "bar-text",
      "bar-colors",
      "label"
    ]
  },
  "ui-property": {
    folder: "ui-property-editor",
    skeleton: { height: "4.5em" },
    attributes: [
      "name",
      "as",
      "default",
      "options",
      "label",
      "description",
      "unsaved",
      "hint",
      "output",
      "error",
      "state",
      "apply",
      "mixed",
      "rules",
      "inline",
      "required",
      "readonly",
      "disabled",
      "width"
    ]
  },
  "ui-property-editor": {
    folder: "ui-property-editor",
    skeleton: { parts: [{ shape: "header" }, { shape: "paragraph", lines: 3 }] },
    attributes: [
      "schema",
      "value",
      "source",
      "selector",
      "readonly",
      "compact",
      "columns",
      "origins",
      "writer",
      "show-defaults",
      "unsaved",
      "output",
      "error",
      "fluid",
      "size",
      "state",
      "equal-width",
      "inverted",
      "loading",
      "disabled",
      "unstackable",
      "stack-with",
      "validate",
      "apply",
      "rules",
      "error-focus",
      "prevent-leaving",
      "debug",
      "label",
      "hint",
      "level",
      "parent",
      "icon",
      "badge",
      "description",
      "hide-empty",
      "collapsible",
      "open",
      "fold-icon",
      "badge-place",
      "sticky",
      "offset",
      "color",
      "dividing",
      "block",
      "appearance",
      "padding",
      "attach-to",
      "scrolling",
      "height",
      "align"
    ]
  },
  "ui-property-group": {
    folder: "ui-property-editor",
    skeleton: { parts: [{ shape: "header" }, { shape: "paragraph" }] },
    attributes: [
      "selector",
      "readonly",
      "state",
      "output",
      "error",
      "columns",
      "flags",
      "label",
      "hint",
      "level",
      "parent",
      "icon",
      "badge",
      "description",
      "hide-empty",
      "collapsible",
      "open",
      "fold-icon",
      "badge-place",
      "sticky",
      "offset",
      "color",
      "size",
      "dividing",
      "block",
      "appearance",
      "padding",
      "attach-to",
      "scrolling",
      "height",
      "align",
      "inverted",
      "loading",
      "disabled"
    ]
  },
  "ui-pushable": { folder: "ui-sidebar", attributes: [] },
  "ui-pusher": { folder: "ui-sidebar", attributes: [] },
  "ui-quote": { folder: "ui-quote", attributes: ["inline", "cite"] },
  "ui-radio": {
    folder: "ui-checkbox",
    skeleton: { display: "inline", width: "6em", height: "1.25em" },
    attributes: [
      "size",
      "color",
      "appearance",
      "padding",
      "invisible",
      "align",
      "disabled",
      "readonly",
      "inverted",
      "selected",
      "value",
      "name",
      "parameter",
      "required",
      "label"
    ],
    formControl: true
  },
  "ui-rail": { folder: "ui-rail", attributes: ["size", "position", "internal", "dividing", "attach-to", "close"] },
  "ui-rating": {
    folder: "ui-rating",
    skeleton: { display: "inline", width: "5.5em", height: "1.1em" },
    attributes: [
      "size",
      "color",
      "disabled",
      "readonly",
      "icon",
      "max-rating",
      "value",
      "clearable",
      "name",
      "parameter",
      "required"
    ],
    formControl: true
  },
  "ui-repeat": { folder: "ui-form", attributes: ["items", "name"] },
  "ui-reveal": {
    folder: "ui-reveal",
    attributes: ["size", "fade", "move", "rotate", "slide", "instant", "clip", "active", "disabled"]
  },
  "ui-root": {
    folder: "ui-root",
    attributes: [
      "display",
      "loading",
      "timeout",
      "theme",
      "size",
      "stack-with",
      "app",
      "width",
      "height",
      "icons",
      "emoji",
      "defaults",
      "assets",
      "fixed",
      "pure"
    ]
  },
  "ui-row": {
    folder: "ui-grid",
    attributes: [
      "header",
      "footer",
      "color",
      "columns",
      "equal-width",
      "divided",
      "spacing",
      "centered",
      "stretched",
      "stackable",
      "doubling",
      "only",
      "reversed",
      "align",
      "vertical-align"
    ]
  },
  "ui-search": {
    folder: "ui-search",
    skeleton: { display: "inline", width: "15em", height: "2.5em" },
    attributes: [
      "size",
      "category",
      "direction",
      "fluid",
      "collapsed",
      "scrolling",
      "resizable",
      "length",
      "align",
      "loading",
      "disabled",
      "readonly",
      "open",
      "placeholder",
      "clearable",
      "value",
      "name",
      "parameter",
      "required",
      "shortcut",
      "url",
      "min-characters",
      "max-results",
      "search-delay",
      "delay",
      "full-text-search",
      "search-fields",
      "ignore-diacritics",
      "highlight-matches",
      "select-first-result",
      "show-no-results",
      "source"
    ],
    formControl: true
  },
  "ui-section": {
    folder: "ui-section",
    skeleton: { parts: [{ shape: "header" }, { shape: "paragraph" }] },
    attributes: [
      "label",
      "hint",
      "level",
      "parent",
      "icon",
      "badge",
      "description",
      "hide-empty",
      "collapsible",
      "open",
      "fold-icon",
      "badge-place",
      "sticky",
      "offset",
      "color",
      "size",
      "dividing",
      "block",
      "appearance",
      "padding",
      "attach-to",
      "scrolling",
      "height",
      "align",
      "inverted",
      "loading",
      "disabled",
      "source",
      "selector"
    ]
  },
  "ui-sections": { folder: "ui-section", attributes: ["collapsing"] },
  "ui-segment": {
    folder: "ui-segment",
    skeleton: { parts: [{ shape: "header" }, { shape: "paragraph" }] },
    attributes: [
      "size",
      "color",
      "appearance",
      "padding",
      "clearing",
      "align",
      "attach-to",
      "seamless",
      "inverted",
      "loading",
      "disabled",
      "scrolling"
    ]
  },
  "ui-segments": {
    folder: "ui-segment",
    attributes: [
      "size",
      "direction",
      "equal-width",
      "wrapping",
      "stackable",
      "appearance",
      "padding",
      "inverted",
      "loading",
      "disabled"
    ]
  },
  "ui-select": {
    folder: "ui-select",
    skeleton: { display: "inline", width: "12em", height: "2.5em" },
    attributes: [
      "size",
      "state",
      "fluid",
      "padding",
      "inverted",
      "disabled",
      "readonly",
      "multiple",
      "placeholder",
      "value",
      "name",
      "parameter",
      "required",
      "options"
    ],
    formControl: true
  },
  "ui-shape": { folder: "ui-shape", attributes: ["cube", "text", "active-index", "direction", "duration", "flip-on"] },
  "ui-side": { folder: "ui-shape", attributes: [] },
  "ui-sidebar": {
    folder: "ui-sidebar",
    attributes: ["position", "width", "transition", "inverted", "blurring", "persistent", "closedby"]
  },
  "ui-sides": {
    folder: "ui-sides",
    skeleton: { display: "inline", width: "8em", height: "4.5em" },
    attributes: ["size", "value", "sides", "disabled", "readonly", "name", "parameter", "required"],
    formControl: true
  },
  "ui-site-breadcrumbs": { folder: "ui-site-breadcrumbs", attributes: ["pages", "current", "label"] },
  "ui-site-links": { folder: "ui-site-links", attributes: ["pages", "current", "report"] },
  "ui-site-nav": {
    folder: "ui-site-nav",
    skeleton: { parts: [{ shape: "paragraph", lines: 4 }] },
    attributes: ["pages", "current", "label", "appearance", "groups", "collapsed", "view", "remember"]
  },
  "ui-site-nav-button": {
    folder: "ui-site-nav-button",
    skeleton: { display: "inline", width: "2.5em", height: "2.5em" },
    attributes: [
      "color",
      "position",
      "value",
      "label",
      "description",
      "icon",
      "image",
      "flag",
      "link",
      "target",
      "appearance",
      "disabled",
      "selected",
      "pressed",
      "padding",
      "kind",
      "closable",
      "toggles"
    ]
  },
  "ui-site-tabs": { folder: "ui-site-tabs", attributes: ["pages", "current", "appearance", "label"] },
  "ui-slider": {
    folder: "ui-slider",
    skeleton: { width: "16em", height: "1.25em" },
    attributes: [
      "size",
      "color",
      "appearance",
      "disabled",
      "readonly",
      "hover",
      "inverted",
      "labeled",
      "range",
      "smooth",
      "ticked",
      "direction",
      "align",
      "min",
      "max",
      "step",
      "tick-step",
      "value",
      "end",
      "step-labels",
      "name",
      "parameter",
      "required"
    ],
    formControl: true
  },
  "ui-space": { folder: "ui-space", attributes: ["inline", "width", "height", "fluid", "grow", "shrink"] },
  "ui-sparkline": {
    folder: "ui-sparkline",
    skeleton: { display: "inline", width: "5em", height: "1em" },
    attributes: ["values", "key", "kind", "marks", "normal-range", "range", "width", "height", "label"]
  },
  "ui-split-panel": { folder: "ui-split-panel", attributes: ["columns", "rows", "resizable", "grows", "min-size"] },
  "ui-stack": {
    folder: "ui-stack",
    attributes: ["direction", "wrap", "spacing", "align", "justify", "fluid", "stackable"]
  },
  "ui-statistic": {
    folder: "ui-statistic",
    skeleton: { display: "inline", width: "6em", height: "4em" },
    attributes: ["size", "color", "direction", "inverted", "fluid", "value", "text", "label"]
  },
  "ui-statistics": {
    folder: "ui-statistic",
    attributes: ["size", "color", "direction", "inverted", "stackable", "stack-with", "equal", "widths"]
  },
  "ui-step": {
    folder: "ui-step",
    attributes: [
      "color",
      "selected",
      "completed",
      "disabled",
      "link",
      "target",
      "appearance",
      "icon",
      "heading",
      "description",
      "parent"
    ]
  },
  "ui-steps": {
    folder: "ui-step",
    skeleton: { height: "5em" },
    attributes: [
      "size",
      "color",
      "ordered",
      "direction",
      "appearance",
      "fluid",
      "equal",
      "attach-to",
      "unstackable",
      "stackable",
      "stack-with",
      "widths",
      "inverted"
    ]
  },
  "ui-sticky": { folder: "ui-sticky", attributes: ["offset", "bottom-offset", "pushing"] },
  "ui-submenu": {
    folder: "ui-menu",
    skeleton: { display: "inline", width: "8em", height: "2.5em" },
    attributes: ["label", "icon", "menu", "flyout-label", "value", "split", "disabled"]
  },
  "ui-summary": { folder: "ui-parts", attributes: [] },
  "ui-tab": {
    folder: "ui-tab",
    attributes: [
      "value",
      "label",
      "icon",
      "selected",
      "active",
      "disabled",
      "loading",
      "lazy",
      "attach-to",
      "parent",
      "appearance",
      "inverted"
    ]
  },
  "ui-table": {
    folder: "ui-table",
    skeleton: {
      parts: [
        { shape: "line", length: "long" },
        { shape: "paragraph", lines: 4 }
      ]
    },
    attributes: [
      "size",
      "color",
      "celled",
      "collapsing",
      "definition",
      "fixed",
      "inverted",
      "selectable",
      "editable",
      "single-line",
      "header-font",
      "sortable",
      "appearance",
      "padding",
      "attach-to",
      "stackable",
      "stack-by",
      "unstackable",
      "scrolling",
      "overflowing",
      "stuck",
      "columns",
      "align",
      "vertical-align",
      "sort-column",
      "sort-direction",
      "sort",
      "search",
      "resizable-columns",
      "client-sort",
      "column-defs",
      "caption",
      "rows"
    ]
  },
  "ui-tabs": {
    folder: "ui-tab",
    skeleton: {
      parts: [
        { shape: "line", length: "medium" },
        { shape: "paragraph", lines: 3 }
      ]
    },
    attributes: [
      "size",
      "color",
      "appearance",
      "inverted",
      "direction",
      "fluid",
      "padding",
      "align",
      "equal",
      "attach-to",
      "value",
      "activation",
      "history",
      "name",
      "parameter"
    ],
    formControl: true
  },
  "ui-term": { folder: "ui-terms", attributes: ["label", "value"] },
  "ui-terms": { folder: "ui-terms", attributes: ["direction", "spacing"] },
  "ui-text": {
    folder: "ui-text",
    attributes: [
      "size",
      "color",
      "state",
      "inverted",
      "paragraph",
      "bold",
      "heavy",
      "italic",
      "underline",
      "strikethrough",
      "highlight",
      "subscript",
      "superscript",
      "all-caps",
      "title-caps",
      "headline",
      "subhead",
      "serif",
      "sans-serif",
      "typewriter",
      "code",
      "placeholder",
      "wrap",
      "ellipsis",
      "disabled"
    ]
  },
  "ui-textarea": {
    folder: "ui-input",
    skeleton: { width: "20em", height: "6em" },
    attributes: [
      "size",
      "state",
      "appearance",
      "fluid",
      "disabled",
      "inverted",
      "readonly",
      "value",
      "name",
      "parameter",
      "placeholder",
      "required",
      "minlength",
      "maxlength",
      "rows",
      "grow",
      "max-rows",
      "send-on-enter",
      "autocomplete",
      "rules"
    ],
    formControl: true
  },
  "ui-theme-editor": {
    folder: "ui-theme-editor",
    skeleton: { height: "30em" },
    attributes: ["base", "value", "pages"]
  },
  "ui-theme-menu": {
    folder: "ui-theme-menu",
    skeleton: { display: "inline", width: "5em", height: "2.25em" },
    attributes: ["show", "size", "inverted", "compact", "bench", "bench-page"]
  },
  "ui-theme-token": { folder: "ui-theme-editor", skeleton: { height: "2em" }, attributes: ["row"] },
  "ui-title": { folder: "ui-parts", attributes: ["link"] },
  "ui-toast": {
    folder: "ui-toast",
    attributes: [
      "type",
      "color",
      "inverted",
      "heading",
      "message",
      "icon",
      "closable",
      "close-on-click",
      "display-time",
      "progress",
      "progress-up",
      "pause-on-hover",
      "compact",
      "actions"
    ]
  },
  "ui-toc": {
    folder: "ui-toc",
    skeleton: {
      parts: [
        { shape: "line", length: "short" },
        { shape: "paragraph", lines: 6 }
      ]
    },
    attributes: ["for", "scroller", "heading", "size", "expanded"]
  },
  "ui-toolbar": {
    folder: "ui-toolbar",
    skeleton: { display: "inline", width: "24em", height: "2.5em" },
    attributes: [
      "size",
      "color",
      "appearance",
      "name",
      "value",
      "choose",
      "position",
      "direction",
      "pagination",
      "icon",
      "labeled",
      "fluid",
      "stackable",
      "centered",
      "wrapping",
      "wrap",
      "inverted",
      "padding",
      "attach-to",
      "fixed",
      "align",
      "equal",
      "items",
      "shrinkable",
      "ticks",
      "icon-column",
      "tabs",
      "interactive",
      "show-keys",
      "scroll-first",
      "scroll-only",
      "max-visible",
      "remember",
      "all-items-icon",
      "reorderable",
      "all-items-at-end"
    ],
    formControl: true
  },
  "ui-tour": { folder: "ui-tour", attributes: ["name", "summary", "dim", "remember", "offer"] },
  "ui-tour-step": { folder: "ui-tour", attributes: ["name", "target", "placement", "dim", "wait-for"] },
  "ui-transition": {
    folder: "ui-transition",
    attributes: [
      "duration",
      "interrupt",
      "allow-repeats",
      "color",
      "inline",
      "inverted",
      "looping",
      "pulsating",
      "disabled"
    ]
  },
  "ui-tree": {
    folder: "ui-tree",
    skeleton: { parts: [{ shape: "paragraph", lines: 3 }] },
    attributes: [
      "choose",
      "filter",
      "tools",
      "label",
      "appearance",
      "column-titles",
      "items",
      "path",
      "size",
      "column-min-width",
      "column-max-width",
      "narrow-before",
      "show",
      "groups",
      "sticky-path",
      "hide-root",
      "sticky-detail"
    ]
  },
  "ui-tree-diagram": {
    folder: "ui-tree-diagram",
    skeleton: { height: "12em" },
    attributes: ["tree", "direction", "foldable", "clickable"]
  },
  "ui-tree-item": {
    folder: "ui-tree",
    skeleton: { parts: [{ shape: "line" }] },
    attributes: ["label", "which", "icon", "value", "open", "selected", "expandable", "group", "band", "count", "badge"]
  },
  "ui-tree-node": {
    folder: "ui-tree-diagram",
    attributes: ["label", "detail", "edge-label", "hover-text", "color", "kind", "folded"]
  },
  "ui-uploader": {
    folder: "ui-uploader",
    skeleton: { width: "18em", height: "9em" },
    attributes: [
      "appearance",
      "destination",
      "action",
      "extensions",
      "multiple",
      "folder",
      "max-size",
      "max-files",
      "drop-zone",
      "message",
      "drop-message",
      "uploading-message",
      "done-message"
    ]
  },
  "ui-value": { folder: "ui-parts", attributes: ["text"] },
  "ui-video": {
    folder: "ui-video",
    attributes: ["src", "autoplay", "muted", "loop", "poster", "controls", "captions", "ratio"]
  },
  "ui-visibility": { folder: "ui-visibility", attributes: ["once", "continuous", "offset", "type", "duration"] },
  "ui-zoom": { folder: "ui-zoom", attributes: ["max-width", "max-height", "shrink", "open", "src", "alt"] }
}
