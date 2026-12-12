# AGENTS.md

This file guides AI coding agents (Claude Code, Codex, and others)
working in `ui/`, Spell UI:  a folder of the kit `spell`.

**READ [the kit's AGENTS.md](../AGENTS.md) and [WWOD](agents/wwod/WWOD.md) FIRST:**
the kit's layout, and the house style every folder shares.
- Only what's local is below.
- A section named like a WWOD rule extends it.

**New to how a `<ui-*>` element works:
READ [the custom elements guide](../guides/custom-elements/custom-elements.html),**
with live elements to click.
- It covers the platform, the DOM element / component pair, the decorators, every hook.
- The rules below are its short form.

## This folder:  Spell UI

- A folder of the kit's ONE repo and ONE package, `spell`, at `~/www/spell/ui/` (epic `repo-split` P20).
  - It was a repo of its own, spell-ui, from epic `repo-split` P8 (cut from spell-app with its history) to P20,
    when it was merged back in with its history.
  - The one repo, install, `yarn.lock` and CI workflow are the kit's:
    [the kit's AGENTS.md](../AGENTS.md), "The kit" and "CI".
- ALL its code is under ONE `src/` (epic `repo-split` P14, Q47):
  - the `ui-*` elements (`src/components/`)
  - the element core and runtime (`src/elements/`, `src/runtime/` ...)
  - its test helpers (`src/test-helpers/`), its node tools (`src/tools/`), its `spell` commands (`src/cli/`)
  - outside `src/`:  its docs folder (`docs/`:  the Spell UI site's viewer page and data), the site bundle (`site/`),
    `scripts/`, `tests/`, the configs
- Its [package.json](package.json) is a FOLDER MANIFEST, not a package:
  a private workspace of the kit's install, still named `spell-ui`.
  - It holds the folder's scripts (so `yarn test` works here), its settings (`"spell"`, `"pageServer"`,
    `"spellPublish"`, `"spellTypes"`) and its dependencies.
  - No `exports`:  the kit's [package.json](../package.json) holds every folder's names.
- It may use, of the kit's `src/`:
  - `spell/element`:  its elements are written on it
  - util's generic files, and the toolchain
  - `spell/server`, for its site tools and tests only
  - Every arrow points DOWN:  the kit's `src/` and `parser/` never import it;  `epic/` and `app/` may.
- Every file is imported as `spell/ui/` plus its path under `src/`, Spell UI's own files too:
  `spell/ui/components/ui-button/UIButton`, `spell/util/string` ("Imports", below).
  - No alias, no `paths`:
    the kit's `exports` and the `spell-source` condition do it ([tsconfig.json](tsconfig.json)).
- `agents/` (WWOD and the three logs):  a link to the kit's `agents/`, git-ignored here.
  - Made by every `yarn install` at the kit's root (its `postinstall`).
- Its design notes are in the epic repo since epic `repo-split` P9 (Q34):
  [its ui notes folder](../spell.epics/guides/ui/notes/).

## Overview

- Spell UI:  beautiful, themeable, accessible components that load themselves on demand, for use in plain HTML or
  any framework;  `ui-*` custom elements, on a modern CSS foundation:
  - Fomantic's vocabulary (`ui small primary basic icon button`)
  - shadow DOM, `@layer`s, OKLCH tokens
  - accessibility built in
  - usable from any framework or plain HTML
- Built on **Solid 2**:  `solid-js` / `@solidjs/web` `2.0.4`, pinned exactly.
- The custom-element layer is the kit's [`element/`](../src/element/AGENTS.md):
  `spell/element`, by the same name on a page.
  - EVERY set's elements are written on it
    (epic `people-and-orgs` P17;  it was Spell UI's own element core until then):
  - `DOMElement`, `UIComponent`, `ElementDefinition`, the reactive members' decorators, `ShadowEvents`,
    `HotDefinitions`, the part, slot and owner contexts, the vocabulary's types
  - It's `@solidjs/element` and `component-register`, folded in and fixed (epic `spell-element`, 2026-10-09).
    Each such file carries their MIT notice.
  - It never imports `ui`:
    [SpellUISettings](src/elements/SpellUISettings.ts) hands it what it needs of Spell UI, as `spell/ui/core` loads.
    - the runtime, the vocabulary layer, style sheets, focus, animations
  - `spell/ui/core` re-exports ALL of it, so `E` holds its names too:  `E.UIComponent`, `@E.state`, as before.
- The approved design:  [the plan](../spell.epics/guides/ui/notes/plan.md).
  - Read its "Decisions" and "Architecture" BEFORE adding a component or runtime service.
  - [The report](../spell.epics/guides/ui/notes/report.md) is the generated status report:
    bundle, perf, hosts, HMR, fallbacks.
- [The status checklist](../spell.epics/guides/ui/notes/status.md):
  per component, its status, tests, size, keyboard, docs page, deferred items.
  - MUST be updated in the same change that builds, finishes or defers anything in it.

### The component and the DOM element

Two words for the two objects behind every tag (epic `wwod-spell-ui`, P15):
- the COMPONENT:  the class behind a tag, `UIButton`, one instance per element.
  - It holds the state, `render()`s the shadow DOM and handles the events.
  - Its base is `UIComponent`.
- the DOM ELEMENT:  the tag in the page, the `<ui-button>` itself, with its attributes, properties and events.
  - An instance of `DOMElement` (or a subclass), as the platform's `<a>` is an `HTMLAnchorElement`.
- They point at each other:  `component.domElement`, `domElement.component`.
- "Host" is only the platform's word now (`:host`, `ShadowRoot.host`).
  "Controller" is retired.

### Layout

- The kit's [`util/`](../src/util/):  `spell/util`, every folder's.
  - Its generic helpers:
    - the decorators `@proto` / `@protoMerged` / `@lazy` / `@once` / `@resets` (`decorators.ts`);
      component files say `@E.lazy`, `@E.once`, `@E.resets`, `E.forget()`
    - `class.ts`, `string.ts` (case, `numberToWord`, `suggest`), `dom.ts` (`closestAcrossShadow` ...), `util.types.ts`
  - [`spell/ui/util`](src/util/index.ts) re-exports it, so source keeps saying `from "spell/ui/util"`.
    Its declarations ship in `dist/_util/`.
  - That file imports util's GENERIC files one by one (`spell/util/class` ...), never the `spell/util` barrel:
    - the barrel also holds spell's utilities (lodash, `chalk` ...)
    - so spell's utilities never reach `ui`'s bundles
    - one of the deep-import exceptions (WWOD §4 › "The barrel, from another sub-system")
  - Where a helper goes:  SEE:  WWOD §8 › "Promotion path".
  - Everything in `spell/ui/util` lands in the `core` bundle (`core.ts` re-exports it), so keep it small.
- [`src/vocabulary/`](src/vocabulary/) (`V`, through the `api` entry):  the naming layer.
  - the vocabulary schema's types, which every set's vocabularies follow:
    `spell/element`'s [vocabulary.types.ts](../src/element/vocabulary.types.ts)
    - This folder re-exports them.
    - It names Spell UI's value sets and topics into them:  `ValueSets`, a `declare module` augmentation.
  - value sets
  - `Vocabulary`:  the registry, translated names, `replace()` for hot reload
  - `Converters`
  - `SharedVocabulary`:  the attributes and states every component takes (`disabled`, `loading`, `visible`, `animation`)
  - NOT `SkeletonText` (skeleton text <=> `SkeletonSpec`):  the kit's since epic `repo-split` P10,
    [SkeletonText.ts](../src/element/SkeletonText.ts), reached by path, `spell/element/SkeletonText`.
    - Why by path:  no page parses skeleton text.
    - Node tools do:  the kit's [root catalog](../src/element-tools/RootCatalog.ts).
- [`src/runtime/`](src/runtime/) (`UI`):  the shared `UI` runtime, ONE instance per page.
  - Made by `globalThis.UI ??= new UIRuntime()`.
  - Components call `UI.load()` on connect, which dynamic-imports this chunk once.
  - Services are classes:
    - `Browser`:  sniffing, and the `UI.browser.supports` flags
    - `Keyboard`, `Overlays`, `Focus`, `Styles`, `Vocabulary`, `I18n`, `Transitions`, `Ids`, `Toasts`, `Modals`
    - `Api` (`UI.api`):  the kit's, `spell/util/Api`, moved down for the places by epic `data` P4
    - `IconPacks` (`UI.icons`), `Sources` (`UI.sources`), `Themes` (`UI.themes`)
- [`src/icons/`](src/icons/):  the icon PACK format, and the built-in packs.
  - the format:  `IconPackIndex`, `IconName`, `BuiltInPacks`
  - the packs:  `icon-packs/<id>/`, SVG files and a `pack.js`
  - Loading and caching are the runtime's (`UI.icons`).
  - Packs are built by [the icon pack builder](src/tools/IconPackBuilder.ts), `yarn icons:pack`.
  - More:  [the icons doc](../spell.epics/guides/ui/notes/icons.md).
- [`src/elements/`](src/elements/) (`E`):  Spell UI's own half of the element core,
  on `spell/element`'s half ([the kit's element AGENTS.md](../src/element/AGENTS.md)).
  - the kit's element's:  `UIComponent`, `DOMElement`, `ElementDefinition`, `Reactive`, `SlotContent`,
    `PartContext`, `OwnerContext`, `HotDefinitions`
  - library-neutral:  `ClassBuilder`, `Validator`, `MenuOptions`, `Shorthand`, `NativeFallback`
    (the `parent` attribute's `ParentLink` is the kit's `spell/element`'s since epic `coherence` P21)
  - on Solid:
    - `FormComponent` + `DOMFormControl` (form controls)
    - `PopoverPanel`:  the panel a control opens under itself (dropdown, calendar, search, icon picker,
      a shrinkable menu's overflow), a `Disclosure` (the kit's `spell/element`) with the popover,
      its `UI.overlays` entry and its anchor on top;  in `core`, as a menu has no value
    - `PartComponent`:  the generic content parts' component, styled by their owner
    - `IconGlyph`;  `CloseButton`, the close button of a box that closes (message, toast, nag, dialog)
    - `LoadableComponent` + `DOMLoadableElement`:  the base of the elements that show a text file
      (`source`, inline text, loading / error look, `save()`)
    - `LoadableBody` + `DOMLoadableBodyElement`:  a section's body, loaded from `source` the first time it opens
      - through `UI.sources`, unless its owner hands in what loads it (`loadText()`:  `<epic-*>` folds, epic `data` P6)
  - [SpellUISettings](src/elements/SpellUISettings.ts):  what Spell UI hands the kit's element as `spell/ui/core` loads
    (`SpellSolid.install()`), a side effect
  - The DOM element bases keep their own files (`DOMElement.ts`, `DOMFormControl.ts` ...).
    - Many families and the static render import them.
    - A DOM element knows its component only by type:  the component imports it, never the other way round.
- [The components folder](src/components/), `ui-<name>/`:
  one folder per component FAMILY, named after its main tag (`ui-button/`).
  - In `src/`, with the rest of Spell UI's code
    (epic `repo-split` P14;  at the folder's top from epic `people-and-orgs` P18 until then).
    - Imported as `spell/ui/components/ui-button` (the family's barrel), `spell/ui/components/ui-button/UIButton` ...
    - Published in `spell` under the short names too (Q47), beside the long ones:
      - `spell/ui/ui-button` and `spell/ui/components/ui-button`
      - the short names:  `"spellPublish": { "exports" }` in [the folder manifest](package.json), which the kit's
        `spell publish` reads (epic `repo-split` P19)
    - Each family's barrel has its own key in the kit's [package.json](../package.json) `exports`
      (`"./ui/components/ui-button"`):  a new family adds one
      (the package exports test, [PackageExports.test.ts](./tests/tools/PackageExports.test.ts), checks).
  - Every FILE in it is named for its COMPONENT, as any class file is named for its class (`UIButton.css`).
  - Its files are listed below ("A family's files").
- [The `ui-components` family](src/components/ui-components/):  the component packs a `<ui-root>` loads,
  through `<ui-components source>` ("Component packs", below).
- [The docs components folder](src/docs-components/), `ui-docs-<name>/`:
  DOC-ONLY element families, the widgets the docs site is built from (`<ui-docs-api>`, `<ui-docs-nav>` ...).
  - Laid out and written EXACTLY like a component family:  same files, same rules.
  - A widget other pages need moves into `src/components/` as a component, its old tag renamed by
    `spell ui rename` (`RENAMED_TAGS` in [OldNames](src/tools/OldNames.ts)):
    `<ui-theme-menu>` (epic `debut` P17), `<ui-toc>` and `<ui-example>` (epic `ui-gaps` P14).
    - A docs widget may use a component (`<ui-docs-api>` names itself a shadow host of `<ui-toc>`,
      `TocIndex.addShadowHost()`), never the other way round.
    - What both sides share is `UIT`'s:  `HeadingLevels`, `CODE_SPAN`, `TocMarks`.
  - Beside `src/components/`, not in it:
    they're the docs site's widgets, not Spell UI's elements (epic `people-and-orgs` P18).
  - But NOT components:
    - no lib entry
    - not in `ComponentDefinitions.all`, nor the component list (`ComponentDefinitions.docs`)
    - every tag filed under the `documentation` topic
  - `<ui-root>` knows them (`yarn gen:root` scans this folder too),
    but loads them only where the page's bundle called `DocsFamilies.add()`.
    - The site's bundle does;  the library's own `RootLoader` never does (epic `wwod-spell-ui`, I12).
  - A family that renders other widgets in its shadow root imports their families in its barrel.
    - Their JSX types:
      - a component tag's are generated (`spell/ui/jsx`)
      - a docs tag (`<ui-docs-search>`) goes in `DocsJSXTags`, loose:  the generated set leaves the docs tags out
  - They read the site's data through `SiteData` ([the components data](docs/__data/components.json5)),
    NEVER the vocabularies.
  - The barrel's header says how to add one.
- [`src/drawings/`](src/drawings/) (`spell/ui/drawings/...`, by file):  what Spell UI's elements show, DRAWN AHEAD on
  the page server (the kit's `SRV.Drawings`, epic `solid-2-final` P15).
  - `CodeOnServer`:  `<ui-code>`'s colours, highlight.js in the server's process;  `MermaidOnServer`:
    `<ui-mermaid-diagram>`'s diagrams, in ONE headless page (the site bundle's second entry, `site/_src/drawings.ts`);
    `ChartsOnServer`:  a `<ui-chart render="server">`, Plot on linkedom in the server's process, its rows read
    there (inline, a file the page server serves, a web address;  epic `ui-chart` P4)
    - an engine's server half plugs in through `ChartsOnServer.engines`;  sparklines are never drawn ahead
  - Spell UI's route module adds them (`drawingRoutes.server.ts`, its part of the page server's settings, `"routes"`).
  - The elements' half:  `GivenDrawings` (`src/elements/`, imported by file:  in no page's first load), which both
    elements ask before loading their engine;
    a text edited since, or a server that can't, draws in the page as always.
  - Node only, every file `.server.ts`;  its tests run in node (`tests/drawings/`, the `ssr` project).
- [`src/static/`](src/static/) (`spell/ui/static`, `SSR`):  the STATIC server render, for SEO.
  - `StaticRender.page()` / `fragment()` turn `ui-*` markup into plain light-DOM HTML in node:
    no shadow DOM, no JS.
  - Or, its SHADOW output (`{ output: "shadow" }`, `spell ssr --shadow-roots`;  epic `solid-2-final` P16):
    each element keeps its tag and gets its shadow root drawn ahead, a declarative template (`StaticShadowRoots`).
    - It paints before any script;  each root links the sheets it adopts in a browser (`StaticStylesheet.shadowLinks()`),
      the same files for every root, and its custom states come as `data-ui-states`.
    - The page keeps its scripts:  each element waits for the runtime, then draws again in place, in the same task
      (`UIComponent`, "Server-drawn shadow roots";  not hydrated:  that was slower, J62).
  - How:
    - stand-in DOM elements are linkedom elements (`ServerDOMElement`)
    - components render with `renderToString`
    - `StaticFlattener` swaps each DOM element for its root
    - `StaticInteractions` wires what works without JS
  - Node only:  NEVER imported by a component or the entry, `spell/ui`.
  - Plan:  [the seo epic page](../spell.epics/epics/seo/seo.plan.html).
  - Server code, so every file is `<Name>.ssr.ts`, `.server.ts`'s short form
    (WWOD §10 › "Server code stays out of the browser bundle").
    - `static.types.ssr.ts`;  tests are `<Name>.ssr.test.ts`, in the `ssr` project.
    - Except the barrel, `index.ts`.
  - Its files import each other through `SSR` (`import { SSR } from "spell/ui/static"`),
    and the element core through `spell/ui/core`.
    - A mark a static initializer reads comes from `./static.types.ssr` directly
      (WWOD §4 › "Circular imports";  `barrel.ssr.test.ts`).
- [`core`](src/core.ts) and [`forms`](src/forms.ts):  the two SHARED lib entries (`spell/ui/core`, `spell/ui/forms`).
  - `core`:  the element core, and the foundation JS every family needs.
  - `forms`:  what only form controls with a VALUE need (`FormComponent`, `DOMFormControl`, `Validator`, `MenuOptions`).
  - Component files import shared code ONLY through these (see "Solid authoring").
- [`src/styles/`](src/styles/):  its own lib entry, `spell/ui/styles`.
  - `layers.css`, tokens, colours, sizes, reset, typography, animations, utilities, `native.css`, `themes/`
- [The folder's entry](src/index.ts):  `spell/ui`.
  - Registers every family (side effect) and re-exports them,
    plus `UIT`, the runtime, styles and icons.
  - The namespaces `E` / `F` / `V` come from `core` / `forms` / the `api` entry.
- The tests (epic `people-and-orgs` P10):
  in the folder's [`tests/`](./tests/), at the same paths as the code they test, under `src/`.
  - [`UIButton`](src/components/ui-button/UIButton.tsx)'s test is
    [`UIButton.test.tsx`](./tests/components/ui-button/UIButton.test.tsx), at the same path under `tests/`.
  - The cross-family tests are in [`tests/test-helpers/`](./tests/test-helpers/),
    the tools' in [`tests/tools/`](./tests/tools/).
  - Spell UI's own helpers are in `src/test-helpers/` (`spell/ui/test-helpers/<Name>`);
    the generic ones are the kit's (below).
  - [Spell UI's Vitest config](vitest.config.ts) finds them there (`dir`).
    - `root` stays this folder, `ui/`, so these still mean Spell UI's files:
      a test's `/src/...` glob, or a `/src/test-helpers/fixtures/...` URL.
  - Every test runs in a REAL browser (Vitest browser mode + Playwright, chromium by default),
    except `*.ssr.test.tsx` (node).
- The generic test helpers are the kit's since epic `repo-split` P10 ([its test-helpers/](../src/test-helpers/)),
  imported as `spell/test-helpers/<Name>`:
  - `Fixture.render(html)` (`Fixture`);  `A11y.check(el)` / `expectAccessible(el)` (`A11y`)
  - `ElementFixture`:  render, wait for `ready`, `flush()`;  `breakRender()`
  - `Viewport`:  resize the test iframe for one test
- [`src/test-helpers/`](src/test-helpers/):  Spell UI's own test utils, the ones that need Spell UI.
  - `Sheets`, `ThemeHarness`, `Keys`, `FallbackStub`, `setup.ts` (the browser projects' setup file)
  - `StubOwner`:  stand-in owners (card, feed ...)
  - `MemberClashes`:  a set's vocabulary attributes named like a base's member;  every set's tests run it over their own
  - `PerfRun` (the dropdown benchmark), `fallback.cases.ts`, `dictionary.es.ts`
  - `Painted`:  a CSS colour as the browser paints it, and its luminance (the maths, the kit's `spell/util/color`)
  - `VisualOpen` + `test.types.ts`:  the visual tests' hooks
  - `visual/baselines/`:  the screenshots (`yarn test:visual`)
  - `fixtures/`:  files the tests load (component packs, sources, an icon pack)
- [`src/tools/`](src/tools/):  package tooling, node scripts run by `tsx` (see [README-site.md](README-site.md), "The tools").
  - Node code:  [tsconfig.node.json](tsconfig.node.json) type-checks it, with `src/cli/`, `scripts/` and the configs.
  - bundle measurement, peer vendoring, import-map smoke pages (framework hosts), LOC, report tables
  - the HMR end-to-end test
  - [the demo](src/tools/demo/):  the `yarn dev` site;  [the visual tests](src/tools/visual/)
  - Results go to `results/` (git-ignored), at the folder's root:  generated output stays out of `src/`.
  - The generic ones are the kit's since epic `repo-split` P10,
    [its element-tools/](../src/element-tools/) (`spell/element-tools/<Name>`):
    - the pack build, the root catalog, `Terminal`, `NodePackage`, `DevServer`
    - the HMR plugin, the elements' Vite settings
  - Environment variables (ours are `SPELL_UI_*`, WWOD §11) are read ONLY in
    [`environment`](src/tools/environment.ts):  by `src/tools/`, `scripts/` and the configs alike.
- [`src/cli/`](src/cli/AGENTS.md):  Spell UI's `spell` commands, which the kit's `spell` loads
  (epic `repo-split` P13, Q42):
  - `spell icon`, `spell ssr`, `spell pack create | add | build | check`, `spell design ...`
  - its list:  [commands.ts](src/cli/commands.ts), named by `package.json`'s `"spell": { "commands" }`
  - their code beside it (`spell/ui/cli/...`), their tests in [`tests/cli/`](./tests/cli/)
- The docs site, modelled on Fomantic's docs:  "The docs site", below.
- Design notes, and the generated `report.md`:
  in the epic repo (Q34, above), [its ui notes folder](../spell.epics/guides/ui/notes/).
  - `plan.md`, `grammar.md`, `theming.md`, `translation.md`, `icons.md`, `fallback.md`, `runtime.md`
- [`scripts/`](scripts/):  one file per yarn script, named for it (WWOD §8 › "File naming").
  - `<group>:<verb>` runs `<group>-<verb>.ts` here:  `site:data` -> `site-data.ts`, `gen:root` -> `gen-root.ts`.
  - generators:  `gen-*.ts`
  - the site's writers:  `site-data.ts`, `site-kitchen.ts`, `site-new.ts`
  - the site bundle's build, `site-bundle.ts`, watched by `site-dev.ts`
  - `site-check.ts`, `tokens-alias.ts`, `design-build.ts`
  - What several scripts share:
    - [`generatedFiles.ts`](src/tools/generatedFiles.ts):  formatting in memory, as `yarn format` would;
      a page's status words;
      write-or-`--check` and splicing:  the kit's `spell/element-tools/generatedFiles`
      (escaping markup:  the kit's `escapeHTML()`, `spell/util/string`)
      - in `src/tools/` since epic `repo-split` P14:  a test reads it too, and only `src/` is imported
    - data:  `iconExtras.ts`, a camelCase helper file here, run by none
  - A class other code uses lives in `src/tools/` (PascalCase), and its script here is a few lines:
    `site-check.ts` -> [`SiteCheck`](src/tools/SiteCheck.ts).
  - A folder of `src/tools/` with its own flags has a `cli.ts` instead, as WWOD §8 says:
    [the tools' cli](src/tools/cli.ts), [the visual tests' cli](src/tools/visual/cli.ts).
- Nothing of spell (epic `repo-split` P2):  no parser, no spell language, no spell markdown engine, prebuilt or not.
  - `<ui-code>` colours with highlight.js, and with any language a page registers (`UI.code.register()`).
  - `<ui-markdown>` draws with marked, `editable`'s preview too.
    A subclass may draw with its own engine (`UIMarkdown.loadEngine()`).
  - Spell's own are the app's subclasses, `<spell-code>` and `<spell-markdown>`
    ([app's AGENTS.md](../app/src/app/AGENTS.md), `components/`).
    Loading `<spell-code>` registers spell with `UI.code`, so a `spell` block in any `<ui-markdown>` is coloured too.
- `reference/Fomantic-UI/`:  a READ-ONLY, git-ignored clone of Fomantic, for porting.
  NEVER edit or import it.

### A family's files

In a family's folder, `ui-<name>/`, every file is named for its component:
- `UI<Name>.tsx` (or `.ts` without JSX):  one component per file.
  - `UIButton.tsx`, `UIButtons.tsx`, `UIOr.tsx`;  family helpers beside them (`SlottedItems.ts`).
  - A family's own DOM element class lives in its component's file, ABOVE the component.
    - `DOMNagElement`, `DOMCheckElement`:  a few members of script API.
    - Above, because its `elementSetup` reads it while the class is defined.
    - Named `DOM<Name>Element`, as the platform's `HTMLAnchorElement`.
    - NO instance fields of its own, only `declare`d ones:  `<ui-root>` defines the tag before its family loads
      (the kit's element `AGENTS.md`, "Defined early";  the catalog test checks every tag).
    - NO one-liner files (Owen:  "try to avoid one-liner files, e.g. BrandColorHost").
    - A big one (dozens of members) may keep its own file, `DOM<Name>Element.ts`;  none does today.
  - It names its component class, `class DOMNagElement extends E.DOMElement<UINag>`:
    - so `this.component` is a `UINag | undefined`
    - and its script API forwards with no cast:  `close() { return this.component?.close() ?? false }`
    - A type only:  `elementSetup.DOMElement` is what pairs them at run time.
  - The other way round:  a component whose code reads its DOM element's own members says so
    with a `declare readonly domElement: DOM<Name>Element`, not a cast (`FormComponent`, `UIBrandColor`).
    - Except where the same class reads it in a field initializer:
      TypeScript calls that "used before its initialization" (TS2729).
    - So `LoadableComponent` keeps its `as DOMLoadableElement` casts.
- `index.ts`:  the family barrel.
  - Calls `define()` for every tag (SIDE EFFECT), and re-exports the classes.
  - Also the family's lib entry (`spell/ui/ui-button`), and its hot-reload boundary.
- `UI<Name>.css`:  the port of Fomantic's `.less` + `.variables`.
  - A second sheet keeps its suffix (`UIDimmer.page.css`), or names its own tag's component (`UIBrandCheck.css`).
- `UI<Name>.en.ts`:  the tag's VOCABULARY, named for its language.
  - ONE per tag, named for THAT tag's component:
    `UIButton.en.ts`, `UIButtons.en.ts`, `UIOr.en.ts`;  `UIFeedEvent.en.ts` for `<ui-event>`.
  - It holds EVERY name the tag uses:
    tag, attributes (kind + allowed values), values, events, slots, parts, states, text strings.
  - Translations become `UI<Name>.<lang>.ts` (`UIButton.es.ts`):
    a `TagDictionary`, with the names and texts only its tag uses.
    - Spanish:  every tag has one, and a NEW TAG MUST too
      ([the Spanish test](./tests/components/components.es.test.ts) fails without it, or on a name used twice).
    - Names several tags share, the shared value sets and `words`:
      once, in [components.es.ts](src/components/components.es.ts), which gathers the tag files into `es`.
    - Names ASCII (`tamano`);  values and texts keep their accents.
  - A tag that's planned but not built is in [the planned components](src/components/components.planned.ts),
    with its Spanish name (epic `ui-gaps`):  it LEAVES that list in the change that builds it
    ([its test](./tests/components/components.planned.test.ts) fails on one already in the root catalog).
    - A two-letter code before `.ts` means a vocabulary:
      the tools find them by it (`VocabularyFiles.languageOf()`), so no other family file is named so.
  - It also holds `topics` and `aka`:
    - `topics`:  2+ ids from `ValueSets.topics`;
      how a newcomer looks for it, AND how widget libraries file it
    - `aka`:  other libraries' and everyday names (`ui-modal`:  `dialog`, `lightbox`)
    - A NEW TAG MUST fill both.
      - [The component definitions](src/components/ComponentDefinitions.ts) roll them up,
        for the docs' component browser.
      - [Its test](./tests/components/ComponentDefinitions.test.ts) fails on a tag without them.
    - A new or moved tag also needs these two, and their tests fail while they're stale:
      - `yarn gen:root`:  `<ui-root>`'s catalog, tag => family
        - [its test](./tests/components/ui-root/UIRoot.catalog.test.ts)
      - `yarn site:data`:  the docs site's data ([its test](./tests/tools/SiteDataBuilder.test.ts))
    - Live:  `UIButton.describe()`.
  - And `skeleton`:  what `<ui-root display="skeleton">` draws for the tag.
    - Written as SKELETON TEXT (`SkeletonText`, its grammar in its header):
      `"inline 6 x 2.5"`, `"2 tall"`, `"18 wide: square image, header, 3 line paragraph"`.
    - LEFT OUT for none, never `"none"`, `null` or `false`:
      an optional property left out (epic `wwod-spell-ui` J26).
    - A component pack's vocabularies write it the same way.
    - [The root catalog](../src/element-tools/RootCatalog.ts), the kit's, parses it into the catalog:
      `yarn gen:root`, or `spell pack build` for a pack.
    - [The vocabularies test](./tests/test-helpers/vocabularies.test.ts) parses every one,
      and fails on a typo or a stale catalog.
- `UI<Name>.types.ts`:  the folder's loose constants, types and shared vocabulary pieces,
  when SEVERAL of its files use them.
  - A constant only one class uses is a module `const` below that class ("Classes").
  - A types file left with one constant is folded away:  no one-liner files.
  - A helper function becomes a private static on the one class that uses it,
    else a static on a small class here.
  - Constants used by SEVERAL folders live in [the shared types](src/components/components.types.ts),
    used as `UIT.<NAME>` from `spell/ui/core`.
  - NOTE:  a types file imports its vocabularies with `import type` only.
    - Vocabularies import values from it, so a value import is a cycle.
    - `UIParts.types.ts` is the exception.
- Vocabularies and types files are PURE DATA:
  - `spell/ui/core` for types only
  - shared constants by value come straight from `components.types`
    (`import * as UIT from "spell/ui/components/components.types"`)
  - Why:  core loads the element layer, which node can't,
    and `yarn site:data` / `yarn gen:root` import every vocabulary in node (tsx).
  - [The vocabularies test](./tests/test-helpers/vocabularies.test.ts) enforces it.
- `UI<Name>.fallback.ts`:  the native fallback (plain DOM, no Solid), shown when the element's render throws.
  - FORM CONTROLS ONLY ("Native fallback", below).
- Tests, in the same folder under `tests/` (`tests/components/ui-<name>/`):
  - `UI<Name>.test.tsx`:  the component
  - `UI<Name>.css.test.ts`:  the sheet, on class-grammar markup
  - `UI<Name>.fallback.test.ts`, `UI<Name>.ssr.test.tsx`, `UI<Name>.a11y.test.ts`, `UI<Name>.perf.test.tsx`
- `examples/`, its `*.html`:  Fomantic's examples in CLASS GRAMMAR:  static markup, for the CSS tests and the site.
- `examples/elements/`, its `*.html`:  the same examples as `ui-*` ELEMENT markup.
  - Used by axe in `UI<Name>.test.tsx`, `yarn dev` and `yarn test:visual`.
- `examples/elements/`, its `<example>.visual.ts`:  optional OPEN states for the visual tests
  ([the visual testing doc](../spell.epics/guides/ui/notes/visual-testing.md)).
- `<tag>.editor.html`:  the tag's PROPERTY EDITOR LAYOUT, one per vocabulary (below, "Property editor layouts").
  - Named for its TAG, not its component (`ui-event.editor.html` beside `UIFeedEvent.en.ts`):
    an editor page is named for its schema, as a program's `Card.editor.html` is, and a tag's schema is its tag.
- Tools that look a family file up by name go through [the family files](src/tools/FamilyFiles.ts).
  The rest match suffixes (`*.en.ts`), whatever the file's name.

### Property editor layouts

Where each of a tag's attributes goes in a property editor:  the spell editor's Inspector, and any
`<ui-property-editor schema="ui-button">` (epic `editor` T97).
- One file per tag, `<tag>.editor.html` beside its vocabulary, for tweaking by hand:
  an editor page, the same shape as a program's own (`Card.editor.html`).

  ```html
  <ui-property-editor schema="ui-action" data-omit="value link target">
    <ui-property-group label="Appearance" data-group="appearance">
      <ui-fields>
        <ui-property name="label"></ui-property>
        <ui-property name="icon"></ui-property>
      </ui-fields>
      <ui-property name="color"></ui-property>
    </ui-property-group>
  </ui-property-editor>
  ```

- To tweak one:
  - move a `<ui-property>` up or down, or into another group, to move its field
  - wrap fields in a `<ui-fields>` to put them side by side on one row, each the same share of it
    (no `<ui-fields>`:  a field takes a row, or half a row by its kind, a size or a yes or no)
  - list an attribute in `data-omit` to leave it out of the editor
  - each `<ui-property-group>` is a section, in order:  `data-group` is its vocabulary group, which the Inspector
    titles in its own words;  `label` is the title elsewhere
- A NEW attribute in the vocabulary is never hidden ([PropertyLayouts](src/property/PropertyLayouts.ts), `place()`):
  - it shows in its group's section, after the section's own fields;  in a section of its own at the end when
    the layout has none for its group
  - `inverted` goes right after `color` instead, wherever `color` is (Owen, epic `editor` T94)
  - [the layouts test](tests/property/PropertyLayouts.test.ts) fails, naming it
    ("ui-button has attributes its layout doesn't place:  ..."), until it's given a place or left out
- A NEW tag needs its file:  the same test fails, printing the file to start from
  (`PropertyLayouts.write()`, the vocabulary's own order, which changes nothing until it's tweaked).
- The test also fails on a name the tag doesn't have (renamed or dropped), and a section with no group.
- Each file is its own small chunk, loaded the first time a property editor needs it (`PropertyLayouts.load()`).

### The docs site

- Spell UI's docs are the Spell UI site:  a Spell guide, `@spell/guides/SpellUI`, one project of notebook pages in
  the app folder's built-in projects (`app/spaces/@spell/guides/SpellUI/`, `SPELL_UI_SITE_FOLDER`).
  - Modelled on Fomantic's docs:  a component has four pages, Usage (its address, `/button`), Examples, API, Theming.
  - Its site file, `SpellUI.spell`, says where each page is and what the side navigation calls it.
  - Shown at `/components/ui/` by the page server, with no editor (epic `editor` P43, Q78):
    every address there gets [the viewer page](docs/index.html), whose `<spell-viewer>` shows the page it names
    (`/components/ui/button/api`).
  - In the editor:  `/run/@spell/guides/SpellUI`, where a page is changed (Change this, Q83).
  - How pages are made:  [README-site.md](README-site.md), "Writing a page".
- ONE place says where the site is and each page's address:  [SpellUIGuide](src/util/SpellUIGuide.ts).
  - The Inspector's docs links, the theme bench, `spell ui icon`, the components catalogue and the page server's
    link mender ask it.
  - It takes the old components pages' names too (`ui-button.html`, `ui-grid.html#ui-column`):
    a link written for them lands on the Spell page.
  - And the other sets' guides, Epic UI's and App UI's (`sets`, `setAddressOf()`, `setMendedPath()`;  epic `editor`
    P44):  `/components/epics/epic-card`, `/components/app/menu-bar`.
- Spell UI's components pages, the HTML ones in `docs/` (`ui-button.html` ...), are gone (epic `editor` P43).
  - With them went `yarn site:index`, `yarn site:sections`, the pages' layout (`__parts/`) and `icons.json5`.
  - The other component sets' followed in P44 (Q82):  Epic UI's and App UI's guides are Spell guides too
    (`@spell/guides/EpicUI`, `AppUI`), and with their HTML pages went the components page template (now `yarn
    site:new`'s own, `src/tools/ComponentPage.template.html`), the component set page template, `SiteDataBuilder`'s
    set mode (`forSet()`), the search file read from HTML pages, and the comments on those pages.
  - The site bundle below stays, though no page of the sets loads it now (Brand's, which may bitrot, aside).
- In two halves, one constant each in [the tools' types](src/tools/tools.types.ts).
- `SITE_PAGES`, the DOCS FOLDER:  [`docs/`](docs/index.html), tracked here, a component set laid out as every set is
  (epic `people-and-orgs` P18;  [spell-app's AGENTS.md](../app/AGENTS.md), "COMPONENT SETS").
  - Served at `/components/ui/`;  its `sitePage` is `index.html` (`"pageServer"` in [package.json](package.json)).
  - What's in it:
    - `index.html`:  the viewer page
    - `__data/` (`SITE_DATA`):  the data the Spell pages read (below)
    - `examples/`:  files the examples load
    - `images/`:  Fomantic's docs images
- `SITE_BUILD`, the BUILD:  `site/`, tracked per branch ([README-site.md](README-site.md):  its files).
  - No set's pages load it since epic `editor` P44 (the brand's aside):  every set's guide is Spell.
  - `site/_assets/`:  GENERATED, NOT committed.
    - Git-ignored since 2026-10-07:  its hashed chunk names churned every diff and merge.
    - The site bundle (`yarn site:bundle`):  `site.js` + `site.css`, which every set's page loads.
      Each family is a lazy chunk;  `icon-packs` is a symlink to [the built-in packs](src/icons/icon-packs/).
    - The page server lays it over each set's pages at `/components/<set>/_assets/`:

      ```html
      <link rel="stylesheet" href="_assets/site.css">
      <script type="module" src="_assets/site.js">
      ```

    - The page server builds it when it starts, if stale, and a page waits for that.
      - `spell bundle --stale`;  `spell/server`'s `Bundle`
      - `.bundle.json` records the sources' hash
    - NEVER edit.
  - `site/_src/`:  the bundle's entry (`site.ts`:  what's in it and why), and the site's layout-glue CSS (`site.css`).
    - Its config:  [vite.site.config.ts](vite.site.config.ts).
    - Listed in `sideEffects`, imported for what they do:  `site.ts`, `snapshot.ts`, `SitePacks.ts`.
      - In the kit's [package.json](../package.json) (a bundler reads the package a name resolves through),
        and the folder manifest's too.
      Before 2026-10-12 `snapshot.ts` wasn't, and the build dropped its snapshot (epic `epic-workflow` P10).
    - It takes the folder above its `_assets/` as the site's root:
      - its layout is `__parts/layout.html` there
      - its data is `__data/components.json5` there
  - The sets that load it:  pages in the components pages' shape, each set in its own `docs/`,
    which the page server serves with this bundle as their `_assets/`.
    - Epic UI at `/components/epics/`, App UI at `/components/app/`
    - It holds `SitePacks.ts`:  `globalThis.SpellUI` (`registerPack`, `packModules`).
      - So a component pack's script shares the page's Solid and Spell UI.
      - A pack's `define()` waits for every family first, as its elements draw Spell UI's in their shadow roots.
      - Every set's layout loads the epics pack (`<ui-components source="/_epic/pack/epics.pack.js">`):
        its `<epic-thread>` and `<epic-comment-pane>` draw the comments,
        which every page loads in its `<head>`:
        `/_epic/assets/spell-comments.js`, spell-epic's (epic `epic-engine`).
    - The pack modules stay whole:
      a page's eager script 305 KB => 555 KB (79 => 155 KB gzipped, measured 2026-10-20).
      - So from epic `epic-workflow` P10 the other sets had a build of their own, `sets.ts` into `site/_assets/sets/`.
      - Then Spell UI's pages loaded the epics pack for the comments too (epic `epic-engine`):  one build since.
    - Each set's side column reads its own `__data/`:
      `SiteDataFile.nav` gives `<ui-docs-nav>` its own start and Foundation links and band titles (absent:  Spell UI's).
- The DATA, `docs/__data/`:  GENERATED, committed.
  - `components.json5`
  - `search.json5`:  every page and its sections, for the site's search
    - Written by `yarn site:check --all` (or `--search`, which only reads), from the Spell pages as drawn
      (epic `editor` P43):  rerun it after adding, renaming or moving a section.
  - The rest written by `yarn site:data`, with the editors' manifests beside them:
    `custom-elements.json`, `html-custom-data.json`, `css-custom-data.json`.
  - And, in `src/`, the JSX types of every `<ui-*>` tag, [`spell/ui/jsx`](src/jsx.ts):
    - each tag's attributes and events
    - each tag's element in the DOM's types (`querySelector("ui-button")`)
    - They type-check in Spell UI's main program, so its own JSX (the docs elements') uses them.
    - Their test, [the JSX check](tests/jsx/jsx.check.tsx), type-checks in the tests' program.
  - Their shapes, `SiteDataFile` / `SiteSearchFile`:
    [the docs components' types](src/docs-components/docs-components.types.ts).
  - And `pages.json5`, hand-kept per-family facts it reads:
    title, summary, status, token-table overrides, `pages` (the sub-tags with a page of their own).
  - A tag's `href` there is still its old components page's name (`ui-button.html`, `ui-button.html#ui-or`):
    `SpellUIGuide` turns it into the site's address.

### Commands

- `yarn review`:  the finishing pass.
  MUST pass before you hand work back.
  - tsc (root, node configs), oxlint `--fix`, oxfmt, every test (`ssr`, `browser`)
- `yarn build`:  tsc, then the vite library build into `dist/`:  what the `spell-ui` npm package ships
  ("Imports", below).
  - entries:  `core`, `forms`, one per family, `styles`, `index`;  and `dist/icon-packs/`
  - `.d.ts` files beside the bundle's `exports` paths, from `declarations()` in `vite.config.ts`
- `yarn test`:  the `ssr` project, then `browser`.
  - `ssr` first:  it writes `ssr-shadow.html` and its sheets in `.cache/`,
    which [the DSD test](./tests/test-helpers/dsd.test.ts) reads.
- `yarn test:all`:  chromium + firefox + webkit (`yarn test:browsers` once first).
- `yarn test:visual`:  screenshot tests of every element example, light + dark,
  against [the baselines](src/test-helpers/visual/baselines/) (Playwright's `toHaveScreenshot`).
  - Its flags:

    ```sh
    yarn test:visual [--os local|linux|both] [--browsers all|chrome|webkit|firefox] [--update] [--grep <family>] [--parity]
    ```

  - `linux`, the default, renders in Playwright's Docker image.
  - `yarn test:visual:update` ~== `--update`.
  - More:  [the visual testing doc](../spell.epics/guides/ui/notes/visual-testing.md).
  - NOT part of `yarn review` (slow, needs Docker),
    but MUST run before a change that alters rendering is handed back:  CSS, markup, tokens, an example.
  - A change that alters rendering MUST update its baselines in the SAME change (`--update`),
    after reviewing every diff in the HTML report.
    NEVER update to silence a diff you haven't looked at.
  - `--static`:  compares the STATIC server render (`spell/ui/static`) with the elements instead.
    - The families:  [the static families](src/static/StaticFamilies.ssr.ts).
    - Report only:  `static-parity.md`, in the visual tests' results.
    - `--os local` by default.
- `yarn dev`:  [the demo](src/tools/demo/), every example as class grammar beside elements.
  Edits hot-reload.
- `yarn icons:pack`:  verifies a folder of SVGs, and writes its `pack.js` (keeping hand edits).

  ```sh
  yarn icons:pack <folder> --id <id> [--sanitize] [--skip-unsafe | --allow-unsafe]
  ```

  - `--sanitize` strips unsafe attributes first.
  - Files that still fail refuse the pack, unless skipped or allowed.
- `yarn vendor`, `yarn measure`, `yarn smoke`, `yarn report`, `yarn test:hmr`:
  see [README-site.md](README-site.md), "The tools".
  - `yarn report` rewrites the tables of [the report](../spell.epics/guides/ui/notes/report.md).
    Run it twice:  no diff.
- `yarn site:build` ~== these three, in turn:
  - `yarn site:data`:  `components.json5`, in `docs/__data/`, and the editors' manifests
  - `yarn site:kitchen`:  the examples of the Spell UI site's Kitchen Sink page, `KitchenSink.spell` (`--check`),
    from every family's `types.html` in `examples/elements/`
  - `yarn site:bundle`:  `site/_assets/`, the other component sets' bundle, sizes printed
  - Rerun it after changing a vocabulary, a family sheet, an example, or any source the site shows.
  - Then commit `docs/__data/` and the Spell UI site:  `site/_assets/` is git-ignored.
    - `spell bundle ui-site` records its sources' hash, so the page server doesn't build it again.
- `yarn site:dev` ([its script](scripts/site-dev.ts)):  `yarn site:bundle`, then live editing.
  - The page server (started if needed),
    while a Vite WATCH build rebuilds `site/_assets/` on every `src/` / `site/_src/` edit,
    and live reload reloads the open pages.
  - Not watched:  `site:data` / `site:kitchen`.
  - A watch rebuild leaves stale hashed chunks:  harmless, they're not committed.
    The page server's next start rebuilds the bundle clean.
- `yarn site:new`:  a new component's four pages in the Spell UI site ([its script](scripts/site-new.ts)).

  ```sh
  yarn site:new <tag> [--title ...] [--summary ...] [--force]
  ```

  - `<Title>/Usage.spell`, `Examples.spell`, `API.spell` and `Theming.spell` (`app/spaces/@spell/guides/SpellUI/`),
    their lines in its site file (`SpellUI.spell`) and its project file, A to Z.
    - A sub-tag its family's `pages` lists gets pages of its own (`ui-radio`).
  - Written as Spell from its [template](src/tools/ComponentPage.template.html), filled in
    memory ([SpellUISite](src/tools/SpellUISite.ts), on [SpellMarkup](src/tools/SpellMarkup.ts);  epic `editor` P42).
    - Its API page gets a section per kind of table its tags have (`<ui-docs-api family only="attributes">` ...),
      from the site's data;  a family of 2+ tags a Tags section first (`only="tags"`).
    - What it couldn't write as Spell (a script that drives an example) it lists, to tidy by hand.
    - Until epic `editor` P43 it wrote the HTML components page too, `docs/<tag>.html`.
  - A guide page (not a tag) is written in the Spell UI site by hand:  it says so, and writes nothing.
  - Leaves a component the site has as it is:  `--force` writes it again.
  - Title, summary and status come from [the pages data](docs/__data/pages.json5).
  - How to write one:  [the pages guide](../spell.epics/epics/spell-ui-pages/PAGES.md).
- `yarn design:build [--out <dir>] [--brand <folder>] [--brand-book <file>]` (`spell design build`):
  the claude.ai design system's files (epic `claude-design`).
  - [Its script](scripts/design-build.ts), on [the design export](src/tools/DesignExport.ts).
  - `--brand`:  a brand package's folder, its `<brand-*>` cards;  `--brand-book`:  Claude Design's brand book.
    - Spell UI's code never names either (epic `repo-split` P5):  `spell design build` passes the brand book from the
      epic repo;  no `--brand` since spell-brand was dropped (epic `epic-engine` T124).
    - Without them:  no Brand cards and no content rules, and the README's "Not synced" says so.
  - Written to `<dir>/project/`;  by default `build/design-system/` (git-ignored).
  - Made from the site's components data, the element examples and the Spell theme.
  - Run `yarn site:data` first, after a vocabulary change.
    - It also writes what editors read ([the element manifests](src/tools/ElementManifests.ts)):
      - in `docs/__data/`, `custom-elements.json`, `html-custom-data.json` and `css-custom-data.json`:
        VS Code's autocomplete for `<ui-*>`, and for their custom properties, parts and states in CSS
      - the JSX types, [`spell/ui/jsx`](src/jsx.ts)
    - [The element manifests' test](./tests/tools/ElementManifests.test.ts) fails while they're stale.
    - And what the spell compiler checks an app's `<ui-defaults>` against (epic `language` P29):
      every tag's attributes, cut down, `src/vocabulary/defaults.generated.ts`
      ([DefaultsTable](src/tools/DefaultsTable.ts);  its test fails while it's stale).
    - And each tag's part of speech, its vocabulary's `partOfSpeech` (epic `language` T124):
      `src/vocabulary/partsOfSpeech.generated.ts`, a small table the bubbly look reads (the app's `BubblyMarkup`)
      to colour a tag's band, without loading Spell UI.
- `yarn site:check <page...> | --all`:
  loads the Spell UI site's pages (`@spell/guides/SpellUI`) as the page server shows them at `/components/ui/`,
  with no editor (Playwright), a page by its address (`/button/examples`) or its tag.
  - `--server <origin>`:  another page server than this checkout's (started if needed).
  - `--site epics` / `--site app`:  Epic UI's or App UI's guide instead, at `/components/epics/` and
    `/components/app/` (epic `editor` P44);  a page by its address or its old page's name (`epic-card`, `MenuBar`);
    no search file.
  - [Its script](scripts/site-check.ts), on [the site check](src/tools/SiteCheck.ts).
  - It fails on:
    - console errors, 404s
    - an undefined or unrendered `ui-*`
    - an empty or hidden toc, a deep link that doesn't land
    - phone-width overflow
    - a nav drawer that won't open
  - Screenshots go in `results/`, its `site-check/`.  LOOK at them.
  - `--all` also writes the site's search file, `docs/__data/search.json5`, from every page as drawn;
    `--search` only does that, clicking through the site in one browser page, with no checks.
- Generators, each writing COMMITTED files (never edit their output):
  - `yarn gen:styles`:  the token sheets in `src/styles/`
  - `gen:icons`:  the built-in icon packs.  Downloads Font Awesome, needs `reference/Fomantic-UI/`.
  - `gen:emoji`:  `ui-emoji/data/`.  Needs `reference/Fomantic-UI/`.
  - `gen:root`:  `<ui-root>`'s catalog
    - In a worktree the page server runs it by itself, a few seconds after a vocabulary changes, or when a page
      finds the catalog stale (epic `epic-engine` P54:  `spell bundle`'s `ui-root`);  on `main` it only says to run it
- `yarn tokens:alias <family> [--write]`:  the codemod of [the theming doc](../spell.epics/guides/ui/notes/theming.md).
  It only prints, without `--write`.
- `yarn tsc`, not `npx tsc`, and no hard-coded `node_modules` paths:
  SEE:  [spell-app's AGENTS.md](../app/AGENTS.md), "Toolchain:  Vite+".
  - Here, node code finds a dependency through the kit's [`NodePackage`](../src/element-tools/NodePackage.ts)
    (`spell/element-tools/NodePackage`).

## UI rules

- Shadow DOM EVERYWHERE, with SEMANTIC shadow markup:  `<button>`, `<dialog>`, `<input>`, `<nav>`, `<table>` ...
  - NEVER a `<div>` where an element exists.
- Inside shadow roots, keep Fomantic's class grammar on those elements:  `<button class="ui small primary button">`.
  - Why:  it's a mechanical port of the `.less`,
    and the app stylesheet / `::part` override language is the known vocabulary.
  - Translated names never touch CSS.
- Booleans:
  - true:  presence, `""`, `"true"`, `"yes"`
  - false:  `"false"`, `"no"`
- Widths:  the attribute is `width`, NEVER `wide`.
  - It takes columns (`4` of 16), fractions (`1/4`), percentages (`25%`).
  - Exception:  `<ui-sidebar>` and `<ui-flyout>` also take Fomantic's width words
    (`very thin`, `thin`, `wide`, `very wide`).
    The element adds them before the noun:  `ui left thin sidebar`.
- Numeric fields are RIGHT-aligned (`text-align: end`, `tabular-nums`):  Owen's standing rule (2026-10-04).
  - The number is set against its trailing unit:  `250°`, `55%`, `16px`.
  - Text fields (a hex, a name) stay start-aligned.
- Chosen state:  `selected` is canonical (checkbox, radio, toggle, items, tabs, options).
  - `checked` is accepted as an alias, on checkbox / radio only.
- Generic content parts style themselves by OWNER CONTEXT:  `:state(in-card)`, via `PartComponent`.
  - The parts:  `<ui-content>`, `<ui-header>`, `<ui-meta>`, `<ui-description>`, `<ui-extra>`, `<ui-actions>` ...
  - NEVER `ui-card-header`.
  - And no `:host-context` (WWOD §18 › "Reach into `ui-*` elements through `::part()` and tokens").
- Events are `CustomEvent`s:
  - `bubbles: true, composed: true`
  - lowercase kebab `ui-*` names (`ui-changed`, `ui-opening`)
  - `detail` carries computed state (`{ value }`, `{ open }` ...), plus `originalEvent`
- Rich data (`options`, `rows`) as JS PROPERTIES:
  real accessors on the class, so frameworks find them with `key in el`.
  - Primitives as REFLECTED attributes.
  - First paint MUST NOT need a rich property:  SSR drops them.
- Vocabulary files own every name.
  - NEVER a string literal for one of OUR attribute / event / slot / part names, in a template or `ClassBuilder`:
    read it through the component's vocabulary.
  - A PLATFORM name is written inline ("Functions & types"):  `aria-label`, `click`, `slot`, `role="list"`.
- Class defaults:  as WWOD §12 › "`@proto static` defaults", plus:
  - vocabulary, default settings and part names are `@proto static` (from `spell/ui/util`),
    so instances carry no per-instance copies
- Libraries:  `lodash-es` only (it tree-shakes).
  - Any other runtime dependency:  WWOD §2 › "Ask before adding a dependency".
- Platform:  WWOD §18 › "Modern CSS" says what's assumed, and what's flagged.
  - assumed:  anchor positioning, no JS fallback ...
  - flagged through `UI.browser.supports`:  Safari's gaps

## CSS

As WWOD §18, plus:

- Units:  sizes derive from the px-valued `--ui-font-size` (default `16px`), and `em` inside components.
  - No `rem` (WWOD §18 › "No `rem`").
- Sizes are ratios of 16.
  - `medium` is a real size meaning "default":  a no-op that emits no class.
- Layers, in order:

  ```css
  @layer ui.reset, ui.tokens, ui.base, ui.components, ui.utilities, ui.theme, ui.app;
  ```

  - Inside `ui.components`, each component declares the sublayers `types, content, variations, states`,
    so states beat variations without `!important`.
- Global sheets:  [`src/styles/`](src/styles/), one file per axis (tokens, colours, sizes, typography, utilities).
  - In `@layer` order, `layers.css` FIRST (its header says so).
- ONE generic rule set for every hue and size, switched by token remap, not per-hue rules.
  - `--ui-color`, `--ui-scale`;  WWOD §18 › "Keep CSS DRY"
- NEVER declare a public component token (`--ui-<tag>-*`) in a component sheet.
  - Declare its private alias instead, and read the alias:
    `--_ui-button-radius: var(--ui-button-radius, var(--ui-radius))`.
  - So values set on the page, an ancestor, the element or `::part()` reach the box.
  - Owner switches are private (`--_ui-card-layout`).
  - See [the theming doc](../spell.epics/guides/ui/notes/theming.md), "Component tokens".
    [The component tokens test](./tests/test-helpers/componentTokens.test.ts) enforces it.
  - Two private shapes, on purpose:
    - `--_ui-<tag>-*`:  a public token's ALIAS
    - `--_<tag>-*` (`--_button-*`):  variation plumbing no page sets
    - NEVER rename one into the other (epic `wwod-spell-ui`, Q13).
- WWOD §18 › "Naming" (PascalCase root classes, nested parts) is for app sheets.
  - Shadow sheets keep Fomantic's class grammar (`.ui.small.button`):  "UI rules" above.
- A phrase of class words (`bottom attached`, `four wide computer`) is styled by its JOINED word,
  `.bottom-attached`, NEVER by a substring (`[class*="bottom attached"]`, the slowest selector there is;
  epic `solid-2-final` P5).
  - `ClassBuilder` writes the joined word beside the words (`ui bottom attached segment bottom-attached`):
    every phrase in [the phrase list](src/elements/ClassPhrases.ts) the class string holds, as a substring,
    exactly what the old selector matched.
  - A class string written by hand in a template goes through `E.ClassBuilder.withPhrases()` (`UICalendar`'s input).
  - A new phrase:  add it to the list, in order.
    [The phrases test](tests/elements/ClassPhrases.test.ts) fails on a substring selector, and on a phrase no sheet styles.
  - Except a page's OWN markup, which no builder writes:
    `UITable.css` (also the page's sheet for a light-DOM table's `<td class="right aligned">`), and inside `::slotted()`.
    The list's `MARKUP_SHEETS` names them;  the table's mirror writes Fomantic's words only (`withoutPhrases()`).
  - Class-grammar markup in tests and on the dev pages gets the joined words the same way:
    `Sheets.render()` / `Sheets.attach()`, `FamilySheets.joinPhrases()`.
- Breakpoints:  `@custom-media` only ([the media sheet](src/styles/media.css)), never a bare px media query
  (WWOD §18 › "Check at phone width").
- Utilities ([the utilities sheet](src/styles/utilities.css);  [the theming doc](../spell.epics/guides/ui/notes/theming.md), "Utilities"):
  - named in the grammar `ui-<property>-<modifier>`:  `ui-text-truncate`, `ui-gap-m`
  - `:` for variants:  `ui-split:column`
  - `-ish` suffix ~== "looks like X but isn't one":  `ui-button-ish`, `ui-link-ish`

## Solid authoring

- Solid's own rules (no writes in an owned scope, staged writes, two-function effects, eager memos):
  SEE:  [the Solid 2 rules](../agents/solid/solid-2.md).
  - Below:  only what's `ui`'s own.
- A tag's COMPONENT is a class `UI<Name> extends UIComponent<typeof nameVocabulary>`
  (or `FormComponent`, `PartComponent`).  It has:
  - `@proto static vocabulary`
  - `@protoMerged static elementSetup`:  what differs from its base.
    E.g. `styleSheets: { nag: nagCSS }`, `DOMElement: DOMNagElement`, `delegatesFocus: false`, a form control's `Fallback` ...
  - reactive members (below)
  - `render()`, returning JSX
  - The DOM element creates one on its first connect, and keeps it (`keepAlive`) until `domElement.dispose()`:
    one Solid draws is disposed by itself once its drawing is let go and it's off the page (DOMElement's
    "Disposed with its drawing", epic `solid-2-final` I34).
  - `UI<Name>.define()` in the family's `index.ts` registers it.
- A FORM CONTROL (`F.FormComponent`) inherits what every control needs:
  - `isDisabled`:  `disabled`, or a disabled fieldset, with its class
    - `elementSetup.disabled` is `"its own"`:  each control disables its native control.
  - `isReadOnly`:  `readonly`, `:state(readonly)`
    - Every form vocabulary declares `readonly`;  each control refuses changes its own way.
  - `labels` (`ControlLabels`, refreshed on connect)
  - `isTouched`:  set by `invalid`, cleared by a reset
  - `formName` (`name`), the `required` rule
  - a click on the DOM element itself calling `activateControl()`
  - NEVER copy one of them into a control.  Instead:
    - override a hook (`activateControl()`, `validationRules`)
    - or set `@E.proto static invalidShows = "once touched"` (`FormComponent`'s header)

### Shared states

SHARED STATES:  states every element takes, though its vocabulary never names them.
- Ours:  `disabled`, `loading`, `visible` and `animation`.
- The platform's:  `hidden` and `inert`.
  - `hidden` is just `visible` turned round.
- Documented on `UIComponent`, "Shared states" and "Shown or hidden" (epic `spell-element` P8, P12).
- `SharedVocabulary` adds them to its `ElementDefinition`, its docs data and its manifests.
- NEVER declare them in a vocabulary just to get them.
  - A vocabulary that declares one keeps its own spec and meaning.
  - NONE may declare its own `visible` or `animation`:  shown and hidden would split into two facts.
- `disabled`:  `:state(disabled)` always (`isMarkedDisabled`:  the attribute, or a disabled fieldset).
  The rest is `elementSetup.disabled`:
  - `"unusable"`, the default:  `isDisabled`, so:
    - clicks are swallowed, `aria-disabled`
    - everything inside is inert and dimmed
    - focus inside moves on (`UI.focus.moveOutOf()`)
  - or `"its own"`:  the family's code says what it means.
    - For where it means more than a look, or where inert would hide text (P11, T9).
    - A form control, `<ui-button>`, `<ui-step>`:  disable their own control, and override `isDisabled`.
    - `<ui-icon>`, `<ui-text>`:  only dim, so their text stays findable.
    - `<ui-transition>`:  pauses.
  - A family that is only a Fomantic look stays unusable, the default.
    - E.g. `<ui-segment>`, `<ui-label>`, `<ui-section>` ...
- `loading`:  `:state(loading)` always (`isMarkedLoading`, `true` only).
  The rest is `elementSetup.loading`:
  - `"loader"`, the default:  `aria-busy`, everything inside inert and dimmed, a spinner over it, `:state(busy)`
  - or `"its own"`:  `<ui-button>`'s spinner, `<ui-segment>`'s veil, `<ui-root>`'s message
- ONE shared inert covers `disabled` and `loading` at once (`hasInertContent`).
  - It clears only the boxes IT made inert:  a family's own (`<ui-form loading>`'s veil) stays (I10).
- `visible` and `hidden`:  ONE fact, two names.
  - Documented on `DOMElement`, "Shown or hidden".
  - `el.visible === !el.hidden`.
    Writing either one, as an attribute or a property, sets it.
  - The `hidden` attribute holds it.
    `visible` is written back only where the page wrote one.
  - Neither written:  `elementSetup.visible` says.
    It's shown by default;  `"hidden"` hides it on the first connect.
  - Both written in markup, and they disagree:  `hidden` wins.
    After that, the latest write wins.
  - The component's `isVisible` follows it (controlled, `visible`).
  - Each change runs the hook `onVisibleChange(visible, animation)`:
    - by default, the animation, on the shadow root's top-level boxes
      (a box the family hides itself is left alone)
    - a family overrides it to show and hide its own way
  - While a hide runs, `:state(hiding)` keeps it on screen (`reset.css`).
  - Once the hide is done:  `:state(hidden)`.
  - At once, before it first draws.
  - `hidden="until-found"` stays the browser's.
  - Renamed, since their old meaning clashed:  `<ui-divider spacer>`, `<ui-reveal clip="none">`.
- `animation`:  Fomantic's names, or `none`.
  - `animationToRun` is the first that applies:
    - motion off:  its own `none`, `--ui-motion: none` from around it, or reduced motion
    - its own value
    - `elementSetup.animation`, by default `"fade"`
  - `none` turns motion off for it and everything inside it.
    - It sets `--ui-motion: none`, and `:state(still)`.
    - That also stills the families' CSS motion (a style query).
- `inert`:  the platform's, left UNSTYLED.
  - Families set it on boxes with a look of their own (`<ui-form loading>`'s veil),
    and overlays on what they cover (`<ui-pushable>` on its pusher).
  - So a generic dim would double up.
- The base class's look is in `reset.css`, which every shadow root adopts:
  - the dim keys on `:state(dimmed)`:
    `disabled` or `loading` the base class's way, on the shadow root's top-level boxes
  - the spinner on `:state(busy)`
  - the hiding on `[hidden]`:  unlayered, so it beats a family's own display rule
    - No family sheet writes its own `:host([hidden])`.
  - The static render maps them through `data-state` and ARIA (`StaticStylesheet`'s unlayered `HIDDEN`).

### Reactive members

**Reactive members** (WWOD §12 › "Reactive members"):  decorators over ONE record per instance.
- They're `spell/element`'s:  [`Reactive`](../src/element/Reactive.ts).
- So `this.x` reads fresh right after `this.x = v` (no flush), and Solid follows the reads in JSX and effects.
- Each member is a TRACKER, the one engine Spell's programs run on too (`spell/util/reactive`;  epic `solid-2-final`
  P26):  a component's `@derived` sees a program's Thing change, and a program's sees a component's member.
- The decorator says how the member works.

#### `@E.state`, `@E.controlled`, attributes

- `@E.state accessor isOpen = false`:  the element's own state.
  - `{ equals }` when needed.
  - Also for a lone value a class of its own holds (`<epic-page>`'s `PageSignals`):  `E.Cell` is gone (P26).
  - A value that CHANGES after it's made is `@E.state`, even where nothing reactive reads it yet.
    The decorator says the intent (`ThemePreference`'s in-memory theme and scheme, `RootSettings.generation`).
  - A value made once and kept:  `@E.lazy get x()`, or `@E.once` on a method (a loader's promise).
  - Handles to things the class started (a timer, an observer, an abort controller) stay plain fields:
    nobody should watch them (`UIToc.queuedUpdate`, `ControlLabels.labelObserver`).
- `@E.controlled("open") accessor isOpen = false`:  the DOM element's property when set, else the starting value.
  - A write goes to the DOM element's property.
  - A user change:  `this.requestChange("isOpen", next, () => this.send(...))`.
    And `isControlledByPage("isOpen")`.
- Attributes:  a getter per vocabulary attribute, `this.size` (converted, fresh), made by `register()`.
  - The class declares them for TypeScript, below the class:
    `export interface UIButton extends E.AttributeValues<typeof buttonVocabulary> {}`.
  - A write (`this.indeterminate = false`) sets the DOM ELEMENT's property,
    under the tag's own name for it (a translated tag's too), so it reflects.
  - A member with an attribute's name wins over its getter (and TypeScript flags a type clash).
    - So name members for what they are:  `isOpen`, not `open`.
    - A BASE class never takes a name any vocabulary uses
      (`elementDefinition`, `validationRules`:  `UIComponent`'s doc, "Base classes").
  - Attributes outside the vocabulary, or a vocabulary attribute's raw text:
    `this.attributes["aria-label"]`, `this.attributes.value`.
    - The DOM string or `null`, by CANONICAL name (a translated tag reads its own).
  - Replaces `this.attrs.x` and `HostAttribute`.

#### Derived values

- `get x()`:  a derived value, as a plain getter, fresh by construction.
- `@E.derived get x()` only for real work:  loops, parsing, class strings, new DOM.
  - The trackers' `Derived`, NOT a Solid memo:
    a memo hears of a change through a staged signal, so it reads stale right after a write.
  - It records the version of every tracker it reads;  a change marks it stale, and it recomputes on its next read.
  - It MUST read only tracked values:  `@state`, `@controlled`, attributes, other `@derived`, a program's Things.
    - A Solid signal or memo, `UI.browser` or a module global can't be seen changing outside Solid.
    - Move it into the record, or keep a plain getter.
  - Its Solid readers hear of a change a microtask later, only if its value moved:
    imperative code and tests flush with `E.flushTrackers()`, never Solid's bare `flush()`.
  - `@E.derived({ equals: E.isSameList })` keeps the old value while an equal one is computed
    (a filtered list keeps its identity).

#### CSS states and ARIA

- `@E.cssState("open")` on a getter or accessor:  `:state(open)` follows it.
  - `cssStates()` only for a computed set.
  - Replaces the old `hostStates()`.
  - A state that only mirrors its attribute, under the same name:
    its name in `elementSetup.cssStates` (`cssStates: ["active", "fluid"]`), no getter.
    - A subclass that adds states spreads its base's list:
      `cssStates: [...TextControl.prototype.elementSetup.cssStates, "inline"]`.
    - `define()` throws on a name the tag has no attribute or member for (a typo).
    - Not the `cssStates()` hook, despite the name:  the hook works out a set in code.
  - Keep a getter (with `@E.cssState`) when something else reads it.
    - `isDisabled`, a base class's hook (`CheckControl.isIndeterminate`), an effect
  - For a state two classes of the chain name, the subclass's member wins.
    For one that a member and `elementSetup.cssStates` both name, the member wins.
- `@E.aria("busy")` on a getter or accessor:  the DOM element's `internals.ariaBusy` follows it.
  - `true` => `"true"`;  `false` / `undefined` => removed;  text as is.
  - `@E.aria("role")`, `@E.aria("label")` ...
  - Short names, one spelling wherever ARIA is written.
    - `E.AriaNames` lists the ones in use (`busy: "ariaBusy"`, for `aria-busy`).
    - A name not there fails TypeScript, so add it there (one line).
  - It stacks with `@E.cssState`, a decorator a line:

    ```ts
    @E.cssState("loading")
    @E.aria("busy")
    get isLoading() { ... }
    ```

  - One effect per element writes them all;  a server render applies it once.
  - The subclass's member wins here too.
  - ARIA that never changes:  `elementSetup.aria`, set once as the component is built, no effect.
    - `{ role: "listitem" }`, `{ role: "status", live: "polite" }`:  the same short names
    - An `@E.aria` member for the same property wins, once it runs.

#### Effects:  `@E.onChange`, `@E.whileConnected`, `@E.watches`

- `@E.onChange("a", "b") onXChanged(a, b)`:  an effect reading the members, calling the method with their values.
  - A function it returns is the cleanup.
  - `{ writesDOMElement: true }` applies once on a server:
    for a method that writes the DOM element beyond ARIA (`:state()`, `tabindex`).
  - Created in `onMount()`, after every field exists.
  - The method runs untracked:  only the members it names re-run it,
    so its other reads need no `untrack()`.
    - To re-run on another member, name it:  there is no tracked mode.
  - Runs only when a member's VALUE changed (`===`, member by member).
    - Why:  a getter member tracks the sources under it,
      and Solid 2 applies an effect on every re-run of its compute.
    - So `startEffects()` puts a memo with `equals` in between.
  - An effect that used to live in `render()` names `isReady` too, and returns early until it's true,
    keeping that timing (`UIShape`, `UISidebar`, `UISection`).
  - `{ defer: true }`:  the method isn't called at the start, only on a change.
    - E.g. `<ui-progress>`'s `ui-changed`.
  - A page-wide value, or one an attribute alias holds:  a getter member over it, named in the list.
    - E.g. `UIEmoji.rootSettingsGeneration`, `CheckControl.checkedAttribute`.
    - `protected`, as `@E.on` methods are.
  - A method may read the members itself, instead of taking their values (`UIMarkdown.onMarkdownChanged()`).
  - Conditional, per-item or object-building effects stay explicit `createEffect`s in `onMount()`.
    - Each with its disable comment ("The lint guard", below).
- `@E.whileConnected watchX()`:  runs each time the element connects.
  - A function it returns is the cleanup, run when it disconnects.
  - Sugar over `@E.onChange("isConnected")`, for a listener or observer
    on `window`, the document or the light DOM that must stop while the element is out of the page.
  - Never on a server.
- `@E.watches({ childList: true, subtree: true }) get slotted()`:
  a member read from the DOM element's light DOM, recomputed when what the options name changes.
  - The options:  `MutationObserver`'s `childList`, `subtree`, `characterData`, `attributes`, `attributeFilter`;
    and `equals`, as `@E.derived`'s.
  - Readers hear of it only when the VALUE moved, so a reader writing the light DOM can't loop.
  - Watching starts on its first read in a browser.
    On a server it's computed once.
  - On a METHOD:  the method is called with the mutations on each change (not at the start), from `onMount()` on.
    - For a change that writes other members (`UIAccordion`'s panels).
  - ONE `MutationObserver` per instance, stopped when the DOM element is released (NOT on disconnect).
  - Replaces an `onSettled()` + `MutationObserver` + `this.x = this.scan()` block.
  - Its options are read while the class is defined:  a module constant they name goes ABOVE the class.
  - These stay hand-written:
    - a watch on another element (a parent, a changing table)
    - one only while connected (`UIForm`), or only while a setting holds (`UIVisibility`'s images)
    - helper classes with their own element (`SlotContent`, `SlottedItems`)

#### Accessors, listeners, untracked actions

- `this.$.isOpen`:  an `Accessor` of any member, for Solid APIs that take one.
  Everyday code reads `this.isOpen`.
- `@E.on("command") protected onCommand(event)`:  a listener on the DOM element, for the element's whole life.
  - `UIComponent`'s constructor adds each through `this.on()` (browser only).
  - It's removed when the DOM element is released.
  - The method runs untracked.
  - `@E.on("slotchange", { target: "renderRoot" })` listens on the shadow root.
    The other options are `addEventListener()`'s.
  - A plain method, not an arrow-function field;  and `protected`, since TypeScript calls a `private` one unused.
  - Replaces a constructor calling `this.on(type, this.handler)`.
  - `this.on(type, listener, { target })` itself, for a listener added later or under a condition.
    - So no vocabulary may name an attribute `on`.
      Fomantic's `on` settings take other names here:
      `<ui-form validate>`, `<ui-dimmer show-on>`, `<ui-popup open-on>`.
    - One stopped by an effect keeps its own `AbortController`, aborted in the cleanup.
- `@E.untracked select(option)`:  an action or handler whose body runs inside `untrack()`.
  - It reads `this.x` plainly, where it used to read `untrack(() => this.x)`.
  - Also on an arrow-function field handed to JSX:
    `@E.untracked private readonly onKeyDown = (event: KeyboardEvent) => { ... }`.
  - Also on a getter read to act on, never to follow:  `@E.untracked private get cssDuration()`.
  - And on a DOM element's script API over its component:
    `@E.untracked get errors() { return this.component?.errors ?? [] }`.
  - NEVER on a method a computation calls to follow its reads:  a getter's helper, JSX, an effect's first function.
    E.g. `UIMenu.itemContext()` stays half-tracked on purpose.
  - `@E.on` and `@E.onChange` methods need none.
  - Nor do the constructor, field initializers and `render()`'s body:
    - every component is BUILT inside `untrack()` (`UIComponent.mount()`, the static render)
    - and `render()` runs once, untracked (`UIComponent.onMount()`)

#### And

- A `disabled` that is only a LOOK:  the default, `"unusable"`.
  - Unless inert would hide text a reader needs:
    then `elementSetup.disabled = "its own"`, and the sheet dims it.
    - E.g. `<ui-icon>`, `<ui-text>`, `<epic-note>` ...
  - `:state(disabled)` comes from `UIComponent` ("Shared states" above), so no `"disabled"` in `elementSetup.cssStates`.
  - ARIA of its own, if any, on a getter:  `@E.aria("disabled") get looksDisabled()`.
  - Never an `isDisabled` override:  the DOM element swallows clicks while `isDisabled`.
- Element-core files import the decorators directly (`import { state } from "spell/element"`):
  their class definitions read them.
  - Component files use `@E.state` (and `@E.proto`).
- Measured (P14 step 1):
  - 1,000 `<ui-divider>`s build in 33 ms (32 before)
  - 1,000 `<ui-button>`s in 100 ms (130 before)

### Imports in component files

Components, DOM element classes AND `UI<Name>.fallback.ts` import:
- shared code ONLY from `spell/ui/core`, and `spell/ui/forms` for form controls
  - never `spell/ui/util`, `spell/ui/vocabulary`, `spell/ui/elements` ... directly
- the family's own vocabulary, fallback, helpers and sheet as peers:  `./UIButton.en`, `./UIButton.css?inline`
- Why:  the lib build puts everything `spell/ui/core` re-exports into `core.js` in `dist/`.
  A leaf imported by a family AND by `core` splits into a hashed third chunk.
  - For the same reason, `core.ts` / `forms.ts` re-export `spell/ui/elements` LEAVES,
    and every `forms` file imports the core through `spell/ui/core`.
  - `yarn measure`'s checks catch a violation.
- Through namespaces (WWOD §4 › "ONE namespace per sub-system"):

  ```ts
  import { E, UI, UIT } from "spell/ui/core"
  import { F } from "spell/ui/forms"
  ```

  - Then `E.UIComponent`, `@E.proto`, `UI.browser`, `UIT.FLUID`, `F.FormComponent` ("Types / Exports").
  - NEVER a bare shared name.
  - Measured (epic `wwod-spell-ui`, Q4):
    - family chunks come out byte-for-byte the same:  Rolldown turns `E.Warnings` back into a plain import
    - `core` pays ~0.8 kB gzipped for the `E` object
- The element core (`src/elements/`) too, though `core.ts` / `forms.ts` re-export its own files.
  - The same two imports;  the `forms` files also `import { F } from "spell/ui/forms"`.
  - Then `E.Warnings`, `E.flatParentFor()`.
  - Never named imports from `./elements.types`, `spell/ui/util`, `spell/ui/runtime` ...
  - EXCEPT what a module reads while it EVALUATES:  a direct import from its file,
    under `// Import directly to avoid circular import` (WWOD §4 › "Circular imports").
    - the base class in `extends`
    - a decorator (`@proto`)
    - a static initializer (`@state static accessor generation = 0`, `RootSettings`)
  - Instance fields, method bodies and types go through `E`.
  - `elements.types.ts` stays `import type` only (`import type { E }`).
  - The `forms` files are the exception's exception:  `extends E.UIComponent` / `@E.proto` are fine there.
    - Why:  the core never imports `forms`, and has always finished loading first.
    - A `forms` peer a class definition reads is still direct:  `FormComponent`'s `DOMFormControl`, `Validator`.
  - [The barrel test](tests/elements/barrel.test.ts) checks every export of both entries is live,
    and that `spell/ui/core` carries every name of `spell/element`.
  - NEVER import an element-core leaf by path (`spell/ui/elements/PartComponent`):  entering the cycle there breaks it.

### Writing reactive code

- **Eager memos and overridables:**  a memo that calls overridable members takes `{ lazy: true }` (or is a getter).
  - Effects that read them are created in `onMount()` (or are `@onChange`), after every subclass field exists.
- **Field order:**  class fields (`accessor`s too) initialize in declaration order, before the subclass constructor body.
  - Declare state ABOVE what reads it in an initializer.
  - Compute a starting value into the initializer:  `@E.state accessor isDirty = this.wasEdited !== undefined`.
- **Where writes go:**  `render()` is an owned scope:  no writes there.
  - Write from event handlers, `onSettled`, promise callbacks, `@onChange` methods (an effect's APPLY),
    or the lifecycle methods.
  - Those that can run inside a Solid render (`onConnect`, the `onFormDisabled` replay)
    defer a plain Solid signal's write with `E.afterSolidUpdate()`;  a reactive member's is fine there.
  - Element PROPERTY writes are always legal.
  - A reactive member's write never throws, and tells Solid at once, inside an owned scope too.
    - The trackers' guard, as for programs:  a computation's SECOND write to one member before things settle is
      skipped, with a dev warning (`refusesWrite()`), so two drawings can't feed each other forever.
  - A reactive member reads fresh right after a write.
    A plain Solid signal still reads the OLD value until the flush:  keep the new value in a local.
  - Tests `await ElementFixture.settle()` / `tick()` (which `E.flushTrackers()`) before checking the DOM.
    Never sleep.
- **Running something later:**  through the timing helpers, never the platform's calls, so the code says WHEN.
  - They're the kit's util's ([`timing`](../src/util/timing.ts)), re-exported by `spell/ui/util` (and `spell/element`).
  - `E.afterSolidUpdate(fn)`:  as soon as the current code finishes (a microtask:  `queueMicrotask()`)
  - `E.beforeNextPaint(fn)`:  just before the next paint (`requestAnimationFrame()`)
  - `E.soon(fn)`:  the next task (`setTimeout(fn, 0)`)
  - `E.after(seconds, fn)`:  once, in SECONDS (`setTimeout()`).
    A promise of `fn`'s result, with `cancel()`.
  - `E.every(seconds, fn)`:  until stopped (`setInterval()`)
  - Each but `afterSolidUpdate()` can be canceled:
    keep what it returns in a field, to cancel a pending one (`this.copiedTimer?.cancel()`).
  - Raw calls stay only in the helpers themselves, and in tests.
- **Events:**  dispatch through `this.send("ui-changed", detail)`:  vocabulary-checked, localized on translated tags.
  - Listen on the DOM element (or its shadow root) with `@E.on("command") protected onCommand(event)`:
    for the element's whole life, untracked ("Reactive members").
    `this.on()` for one added later, or under a condition.
  - Inside a component, `onClick={...}` for native events.
    - No `on:` namespace, no `prop:` (epic `solid-17`).
    - A `ui-*` event:  a ref that adds the listener, `ref={(menu) => menu.addEventListener("ui-choosing", f)}`
      (its element knows its tag's events, `event.detail` typed).
      - Not `on-ui-changed={f}` inside a component, though it works:  Solid's dev build warns
        `LOWERCASE_EVENT_ATTRIBUTE` once per name, and the editor's console must stay clean (epic `editor` I98, I291).
    - Rich data as a plain prop, `options={[...]}`:  a function or object reaches the element as itself.
    - Both through the kit's element framework, its `RichAttributes`:
      Solid sets a prop it doesn't know with `setAttribute()`, which our elements take over.
  - A THIRD-PARTY Solid app does the same ([the Solid host app](src/tools/frameworks/solid/app.tsx)).
    Our app:  WWOD §17 › "Events:  `onClick`, or `on()` for `ui-*`".
    - `spell/ui/jsx` types both ways in ([README-frameworks.md](README-frameworks.md), "Events"):
      - the `ref`'s element knows its tag's events, `event.detail` too
      - `on-ui-changed`, one prop per event, typed
      - rich data by its plain name (`options`);  its `prop:` name is typed too, `@deprecated`:
        only compiled Spell still writes it
    - So an event's `detail` in its vocabulary is TypeScript.
      A Spell UI type it names goes in `JSX_DETAIL_TYPES` ([the element manifests](src/tools/ElementManifests.ts)),
      else `yarn site:data` throws.
  - Listeners OUTSIDE a component see `event.target === domElement` (`composedPath()[0]` is the inner element),
    and an app's delegated `onClick` on a `ui-*` tag runs once.
    - `ShadowEvents` guarantees it, by undoing what Solid's shadow-root delegation leaves on the event:
      `target`, `currentTarget`, its handled marker.
    - NEVER work around a wrong `target` in a component:  fix it there.
- **`keepAlive`:**  a removed element keeps its reactive root, until `dispose()`.
  - So anything page-wide (overlay entries, document listeners) follows `isConnected`, never disposal.
  - Moved, or on a page kept drawn (`KeptPages`), it lives on;  taken off for good, it's disposed:
    - one Solid drew, once the drawing that made it is let go (a `<For>` row taken out, a kept page let go)
    - one in a shadow root, with its host, drawn or made from HTML (a `<ui-markdown>`'s `<ui-code>`)
  - An element made in an effect's callback has no drawing (the callback has no owner):  make it under the
    drawing's owner (`runWithOwner()`), or it lives until `dispose()` (a table's header row did, I34).
- **Slots carry no Solid context:**  an element's root is owned by whoever CREATED it,
  never by the `<slot>` it's assigned to (epic `spell-element`, Q8).
  - So a `<slot>` may live in any `<Show>` / `<Dynamic>` branch.
  - But context provided around it never reaches slotted elements:
    owner data goes through `PartContext` / `OwnerContext`.
- **Native fallback:**  when a render throws, the element:
  - logs once, dispatches a cancelable `ui-error`
  - gets `:state(errored)`, and shows its fallback
  - Its siblings keep working ([the fallback doc](../spell.epics/guides/ui/notes/fallback.md)).
  - Only FORM CONTROLS have a fallback of their own,
    so a broken control still submits its value, validates and resets.
    - `Fallback: <Name>Fallback` in `elementSetup`:  plain DOM on `NativeFallback`, same class grammar, no Solid.
    - Which:  button, input / textarea, checkbox / radio, dropdown, select, search, calendar, slider, rating;
      brand's colour picker and composer.
    - The list and why are in [the fallback doc](../spell.epics/guides/ui/notes/fallback.md).
    - Owen, epic `wwod-spell-ui` P15:  "ditch the fallback stuff unless it's necessary for e.g. form functionality".
  - Every other family has none:  a broken element shows a bare `<slot>`, so its children still show.
- **Hot reload** (`yarn dev`):
  edits to a family's components, vocabulary, fallback or sheet update live instances in place.
  - Internal state (a query, an open menu) resets.
  - These reload the page:
    - changes the platform reads once:  observed attributes, `formAssociated`, the DOM element's class, shadow options
    - edits to shared code:  `core`, `forms`, `src/elements/`, `spell/element`, the runtime
  - `yarn test:hmr` MUST pass after touching `HotDefinitions`, `UIComponent.define()` (`spell/element`'s)
    or [the Vite plugin](../src/element-tools/HotElements.ts), the kit's `HotElements`.
- **One Solid per page:**  every Vite config dedupes `solid-js` / `@solidjs/web`
  (`SOLID_DEDUPE`, the kit's [element config](../src/element-tools/elementConfig.ts)).
  - NEVER `import * as` a Solid package in shipped code:  it pins every export into bundles and vendored copies.
- SSR:  anything that reads the DOM in a constructor needs an `isServer` guard
  ([the SSR test](./tests/test-helpers/ssr.ssr.test.tsx)).
  - Static render (`spell/ui/static`):  as WWOD §12 › "Brand checks only where `instanceof` can't work", plus:
    - DOM elements are linkedom elements, and node has no such globals.
    - So NEVER `instanceof Element` / `Node` / `ShadowRoot` / `HTMLSlotElement` in shared code:
      use `nodeType`, `localName`.
  - An effect whose APPLY writes the DOM element is one of:
    - an `@E.aria` member (`internals.role`, ARIA)
    - `@E.onChange(..., { writesDOMElement: true })` (states, `tabindex` ...)
    - Why:  the server build never runs an apply, so a plain `createEffect` leaves the static output without it.
  - Constant ARIA:  `elementSetup.aria`.

### The lint guard

THE LINT GUARD (epic `spell-element` P10):  `yarn lint` holds component files to the rules above.
- Its rules are named `spell-ui/*`.
- Where:  EVERY set's component folders (all written on `spell/element`).
  - `PATTERN_FOLDERS`, in [the toolchain's lint settings](../src/toolchain/lint.ts):
    - `ui`:  `src/components/`, `src/docs-components/`
  - The others, by `patternLintIn()` in their own `vite.config.ts`:
    - spell-epic:  `src/components/`
    - spell-app:  `src/app/components/` (`<spell-viewer>`, `<spell-editor>`;  since epic `people-and-orgs` P17)
  - NOT the rest of the app (WWOD §17's function components),
    NOT the element core (`spell/element`, `src/elements/`), NOT tests.
- What it flags ([the rules](../src/toolchain/lint.patterns.ts)).
  Each message names the decorator or helper to use instead.
  - `no-solid-effect`:  `createEffect`, `createRenderEffect`, `onSettled`, `onMount` imported from `solid-js`
  - `no-mutation-observer`:  `new MutationObserver(...)`
  - `no-dom-element-listener`:  `addEventListener` on `this.domElement`, or on a `domElement` local
  - `no-untrack`:  `untrack(...)`
  - `no-raw-timer`:  `setTimeout`, `setInterval`, `queueMicrotask`, `requestAnimationFrame`
  - `no-function-component`:  an exported PascalCase function drawing JSX
- A use that has to stay says why, on the line above.
  The same rule for every package:

  ```ts
  // oxlint-disable-next-line spell-ui/no-mutation-observer -- watches its PARENT, another element
  ```

  - It also goes on the allow-list in [the lint patterns test](./tests/tools/LintPatterns.test.ts),
    with the same reason.
  - The test fails on a disable comment the list doesn't name, so every exception is seen in review.

## Component packs

- A COMPONENT PACK is another package's custom elements, with any tag prefix (`epic-`, `x-` ...),
  loaded on demand by `<ui-root>` like Spell UI's own:

  ```html
  <ui-root><ui-components source="epics.pack.js"></ui-components><epic-page>...</epic-page></ui-root>
  ```

  - From epic `epic-components` P1.
  - Restated in `wwod-spell-ui`'s names when `main` merged in (2026-10-08),
    in place of `wwod-spell-ui` P12's JSON packs.
- The pack is ONE classic script a page names, which registers it at once;  its families are ES modules beside it,
  each loaded the first time one of its elements is made on the docs pages, all at once elsewhere (`loadFamily`,
  `define()`;  epic `solid-2-final` P7).
  - Built by the kit's pack tooling, [ComponentPack](../src/element-tools/ComponentPack.ts)
    (Spell UI's from epic `repo-split` P5 to P10):
    - `spell-pack build | check [<folder>]`, the kit's bin ([its script](../bin/spell-pack.mjs)),
      run from the pack's own folder or repo:  `epic/`'s `yarn pack:build` / `pack:check`
    - Spell UI's `spell pack build <pack>` ([its cli/](src/cli/AGENTS.md)) finds the pack by name,
      and calls the same tool
    - `spell-pack` runs the tool's source through `tsx`, with the PACK's `tsconfig.json`:
      the pack's vocabularies import by package name (`spell-x/...`), as its own build resolves them.
    - Its generated files name `spell pack build <pack>` (epic `repo-split` P14, `spell-pack 2`).
  - A SPELL PROJECT's pack :  its project file says
    `"componentPack": { "name", "prefix" }`, the same shape, read by the same `ComponentPack.read()`;  its families in
    its `components/`.
    - Built by `spell compile` with its compiled output, into `__pack/` in its build folder, never committed;  loaded
      by the runner wherever it or a project importing it runs (no `<ui-components source>`);  rebuilt by the page
      server as an element is saved, and swapped into open pages (`PackHotSwap`).
    - Its build writes a SOURCE entry too, `<name>.pack.ts`:  the same registration, each family imported from its
      source, which Spell's own dev server serves for hot replacement (spell-app's `PagePacks.load()`).
    - [The editor's README](../app/README-app.md), "A project's own elements".
  - A new pack:  `spell pack create <name>` writes a repo of its own
    (ALL its code in ONE `src/`, its families in `src/components/`, imports by package name);
    `spell pack add <pack> <tag>` adds a family, its test and its `exports` key ([templates](src/cli/templates/)).
  - As it runs, it calls `SpellUI.registerPack({ name, prefix, catalog, define })`.
  - `catalog` has `ROOT_CATALOG`'s shape (`RootCatalogEntry`:  a folder and a parsed skeleton).
    - Read from the pack's `<Name>.en.ts` vocabularies by [the root catalog](../src/element-tools/RootCatalog.ts),
      as `yarn gen:root` reads ours (skeleton text, "Overview").
  - `prefix` ends in `-`, is never `ui-`, and starts every catalog tag.
  - A pack's families are written like ours ([spell-epic's AGENTS.md](../epic/src/AGENTS.md)).
- The `ui-components` family ([its folder](src/components/ui-components/)) holds the runtime side:
  - `<ui-components source>` (`UIComponents`):  invisible, no logic, no fallback.
    - The root reads its `source`.
    - The root's barrel imports the family, so it's always defined with the root.
  - `ComponentPacks`:  static, one per page.
    - `load(source)` adds a `<script>` once per resolved URL.
      An already registered name resolves at once.
      - `load(source, { module: true })`:  an ES module registering its pack as it runs, imported (a pack's source
        entry, from a dev server).
    - `register()` finds its load by `document.currentScript`,
      else by the name the file implies (`epics.pack.js` => `epics`).
      Then it calls `define()`, and adds the catalog and prefix.
    - `entryOf()`, `owns()`:  for the root.
  - A `define()` may return a promise, when it imports its families first.
    - The load resolves once that settles, so the root waits for the tags.
    - spell-app's `spell.pack.js` (`<spell-viewer>`, `<spell-editor>`) imports two ES modules that way.
      It's built by Vite, not `spell pack build` ([app's AGENTS.md](../app/src/app/AGENTS.md), `components/`).
  - A pack's events keep their own names (`spell-open`).
    - Only Spell UI's `ui-*` ones take a translated tag's prefix
      (`Vocabulary`;  [the translation doc](../spell.epics/guides/ui/notes/translation.md)).
  - `registerPack()`:  exported from `spell/ui` and the family's barrel.
    - The docs bundle puts it on `window.SpellUI`.
    - So does the site's bundle ([SitePacks.ts](site/_src/SitePacks.ts)).
  - A `define()` still running (it loads its families first):
    a root that finds one of the pack's tags undefined meanwhile waits for it, rather than calling it failed
    (`ComponentPacks.whileDefining()`).
- The root (`UIRoot`, `RootLoader`):
  - its first settle round also waits for its packs
  - `RootLoader.undefinedTags()` / `entryOf()` know registered prefixes and catalogs
  - skeletons are found again when a pack registers:  its catalog arrives WITH it, so there's nothing to draw before
  - a pack that fails or times out is a `RootFailure`:  `{ tag: "ui-components", reason, source }`
    - shown in `ui-error`, and in `ui-ready`'s `failed`
    - and a console ERROR naming the `source` (`Warnings.error()`)
    - The root still gets ready.
- Modules a pack shares with the page are `SpellUI.packModules`:
  the specifier its build leaves external, by the name its source imports it by (epic `repo-split` P14, Q45)
  => the page's module.
  - ONE list of them, with the page's module holding each:  `PackModules`
    ([its file](src/components/ui-components/PackModules.ts));  the site's bundle and spell-app's pages fill theirs
    from it (`PackModules.share()`), each handing its own copy of each holder;  spell-epic's docs bundle, with the
    holders it has loaded (`PackModules.fill()`).
  - `solid-js`, `@solidjs/web`, `spell/element`, `spell/ui/core`, `spell/ui/forms`
  - `spell/element`, what a pack's elements are written on, is Spell UI's core module:  it carries all of it.
  - The site also offers the families a pack's elements may extend, once they load:
    `spell/ui/components/ui-code`, `spell/ui/components/ui-markdown`, `spell/ui/components/ui-root`.
  - Built in two places, never in the library:
    - [the docs bundle's entry](../epic/src/tools/_assets/spell-ui.entry.js), spell-epic's
    - the site's bundle, every component set's ([SitePacks.ts](site/_src/SitePacks.ts))
  - Those are the two places a Solid package is `import * as`'d, on purpose:
    a pack may use any export, so they must all stay ("One Solid per page" above).
  - A new specifier goes in `PackModules.HOLDERS` AND in the pack build's externals
    (`PACK_MODULES`, the kit's [packModules.ts](../src/element-tools/packModules.ts)):  every page's map fills from
    the first.
  - So a pack's elements extend the page's own `UIComponent` / `DOMElement`.
- Tests:  [the component packs test](./tests/components/ui-components/ComponentPacks.test.ts).
  - On [the classic fixtures](src/test-helpers/fixtures/component-packs/), served by Vitest's dev server.

## Decorators

As WWOD §12, plus:

- [The decorator pre-pass](../src/toolchain/decorators.ts), the toolchain's (`spell/toolchain/decorators`),
  is used by `vite.config.ts`.
  - Through `baseConfig()`, shared with `vitest.config.ts` and the site bundle's `vite.site.config.ts`;
    it starts from the kit's `elementBaseConfig()` ([element config](../src/element-tools/elementConfig.ts)),
    which the pack build uses too.
- The decorator pre-pass MUST run BEFORE the Solid plugin:  the Solid compiler must see decorator-free code.
  - Both are `enforce: "pre"`;  `baseConfig()` orders them.
- It lowers `accessor` fields too (`@E.state accessor x`).
- It keeps decorator metadata, which `@cssState` / `@onChange` record their lists in:
  `Symbol.metadata`, or esbuild's `Symbol.for("Symbol.metadata")`.

## Types / Exports

As WWOD §8, plus our self-namespaces:  one per lib entry, since each entry is its own bundle.

| Name | Is | What's in it |
| --- | --- | --- |
| `E` | `spell/ui/core` | the element core and the foundation:  `E.UIComponent`, `E.proto`, `E.flushTrackers`, `E.Converters`;  `spell/element`'s `E` is the element half of it, the same objects |
| `F` | `spell/ui/forms` | what only form controls need:  `F.FormComponent`, `F.MenuOptions` |
| `UI` | the runtime singleton, from `spell/ui/runtime` | an instance, read like an app singleton;  never through `E` |
| `UIT` | `spell/ui/components/components.types` | the constants, types and `ToggleCommands` several families share:  `UIT.FLUID`, `UIT.Key.enter`, `UIT.ToggleCommands.action(...)`, `UIT.SelectValue` |
| `V` | `spell/ui/vocabulary` | namespaced through `vocabulary.api.ts`, from the `api` entry only (why:  that file's header) |
| `SSR` | `spell/ui/static` | node only |

- `UIT` is exported from `spell/ui/core` and `spell/ui`:  never flat, never through `E`.
- The components barrel exports classes by name (`UIButton`, `UIDropdown`), no namespace.

## Imports

As WWOD §4, plus these deliberate EXCEPTIONS.

- ONE name per file, the same from every folder (epic `repo-split` P14, Q47;  P20):
  `spell/ui/` plus its path under `src/`, no extension, inside `ui/` too.
  - `spell/ui` (the folder's barrel), `spell/ui/core`, `spell/ui/components/ui-button`,
    `spell/ui/components/ui-button/UIButton`, `spell/ui/test-helpers/Sheets`, `spell/ui/tools/SiteDataBuilder`,
    `spell/ui/components/ui-parts/UIParts.css?inline`
  - Same-folder peers stay `./UIButton.types`;  NEVER a `../` climb, NEVER an alias.
  - Files outside `src/` (`scripts/`, `tests/`, `site/_src`, the configs) import `src/` the same way.
  - What code imports from OUTSIDE `src/` has an explicit key in the kit's `exports`:
    - `spell/ui/vite.config.ts`, `spell/ui/vite.site.config.ts`
    - `spell/ui/site/_src/site.types`, `SitePatch`, `SiteSections`
  - The folder manifest is found through the package (`spell/package.json`, then `ui/package.json`), never by a path
    from another folder.
- How every tool finds them:  the kit's [package.json](../package.json) `exports`, no alias table anywhere.
  - TypeScript:  the `spell-source` condition (`customConditions` in [tsconfig.json](tsconfig.json))
    reads Spell UI's SOURCE, from every folder.
  - Only a program that reads declarations (the app's node program, a project beside the kit) gets the built ones
    (`types`, `ui/dist-types/src/...`, `spell-types`).
  - Vite, Vitest, `tsx`:  `default`, the source, adding the extension themselves.
  - Every folder barrel has an explicit key (`"./ui/components/ui-button"`, `"./ui/runtime"` ...):
    `tsx`, run through `node_modules/spell` (the kit's page server loading a route module), finds a file without its
    extension but not a folder's `index`.
  - Plain node (a Vite config another folder's config imports) needs the extension written:
    `vite.config.ts` imports `spell/ui/tools/environment.ts` (the `"./ui/*.ts"` key).

- Component files import shared code from `spell/ui/core` / `spell/ui/forms` only, as `E` / `F` / `UI` / `UIT`
  ("Solid authoring").
  - Folder peers stay direct imports (`./UIButton.types`), one statement per module.
- The element core (`src/elements/`) imports itself the same way, through `E` / `F`, NOT its peers.
  - Only what a module reads while it evaluates comes from its file directly ("Solid authoring").
- Vocabularies and types files value-import `UIT` as `import * as UIT from "spell/ui/components/components.types"`,
  not through `spell/ui/core`.
  - Why:  they're PURE DATA that node imports (`yarn site:data`, `yarn gen:root`),
    and `core` loads the element layer, which node can't ("Overview", `UI<Name>.types.ts`).
- What sits BELOW `core` NEVER imports the `spell/ui/core` entry:
  - below it:  `spell/ui/runtime`, `spell/ui/vocabulary`, `spell/ui/icons`, `spell/ui/util`, types files
  - they take shared helpers by name from `spell/ui/util` (no namespace of its own), and `UIT` as above
  - Why:  `core` re-exports the runtime's loader.
    So a lazy runtime chunk importing the entry makes Rolldown split the modules both reach
    into a chunk every page loads (epic `wwod-spell-ui`, I16;  `yarn measure` catches it).
- `src/tools/` and `scripts/` are node code, by package name like the rest:
  `spell/ui/tools/SiteCheck`, `spell/element-tools/Terminal`, `spell/server`;  peers stay `./tools.types.ts`.
  - PAGE scripts Vite serves or SSR-loads (the demo's `*.ts`, the visual tests' `fixture.ts`, `StaticFixture.ts`,
    `StaticDocument.ts`) import Spell UI as `src/` does (`SSR` for `spell/ui/static`).
  - [`StyleGenerator`](src/styles/StyleGenerator.ts):  a leaf file, never a barrel with `?inline` CSS
- The other folders (`epic/`, `app/`) and projects beside the kit import Spell UI the same way, by those names:
  everything in `src/` is importable while developing (Q47 reverses J38), through `exports`.
  - What their code, tools and tests import:
    - `spell/ui/core`, `spell/ui/components/ui-code`, `spell/ui/property`, `spell/ui/test-helpers/MemberClashes`
    - `spell/ui/components/ui-toc/TocIndex`, `.../HashLanding`, `.../PageOutline`:  a family's LEAVES, on purpose
      (epic `ui-gaps` P14).
      - Plain DOM, no element:  a page's sections, the one in view, landing on a link's target.
      - The docs site's sections and search, the docs widgets, the site's node scripts and the `epic/` folder's
        docs runtime read a page with them, without defining `<ui-toc>`;  what they keep page-wide is on `globalThis`.
    - `spell/ui/components/ui-example/ExampleSource`:  the examples' markup, kept before they upgrade (the site's
      first import), without defining `<ui-example>`.
    - `spell/ui/components/ui-zoom/ImageZoom`:  a family's LEAF, on purpose (epic `ui-gaps` P14).
      - Plain DOM, no element:  the page's ONE zoom for its screenshots, and which images open in it.
      - The docs runtime imports it alone, so its bundle holds no second `<ui-zoom>`;
        a component pack shares the page's (`PACK_MODULES`), for `<epic-field>`'s request thumbnails.
    - the site and static tools (`spell/ui/tools/SiteDataBuilder` ...)
    - `spell/ui/vite.config.ts` (`baseConfig()`)
    - `spell/ui/test-helpers/setup.ts` (a browser test project's `setupFiles`)
  - NOT the generic test helpers, the pack tooling or `SkeletonText`:  the kit's since epic `repo-split` P10
    (`spell/test-helpers/...`, `spell/element-tools/...`, `spell/element/SkeletonText`).
  - PUBLISHED twice, both by the kit's `spell publish` (the kit's AGENTS.md, "Commands"):
    - inside `spell`, under `spell/ui/...` (epic `repo-split` P19, J197):
      - one JavaScript file per source file, so every name in `src/` resolves from npm too, by the same name
      - `spell/*` stays an import, never a copy:  a page loads one `DOMElement` (C22)
      - what ships:  `"spellPublish"` in [the folder manifest](package.json) (`tools/`, `cli/`, `test-helpers/` and
        the examples left out;  the icon packs as they are;  the short names `spell/ui/ui-button`)
    - as `spell-ui`, the Vite library bundle `yarn build` makes in `dist/` (Q63):  Spell UI on its own,
      `spell-ui`, `spell-ui/core`, `spell-ui/ui-button` ...
      - It holds its own copy of the kit's element code, so a page loads EITHER it or `spell`'s `spell/ui/...`,
        never both.
    - `yarn smoke` and `yarn measure` check that bundle locally.
    - An import map's names are the published ones (`DIST_IMPORTS`, `PropertyEditorPages`' `spell/ui/ui-property-editor`).
- The kit's `util` and `element` ship inside the bundle's `dist/` (the `spell-ui` package, above):
  `declarations()` in [vite.config.ts](vite.config.ts) maps their npm names to their source,
  and rewrites them, and Spell UI's own names, as relative paths.

## Comments & docs

As WWOD §6, plus:

- An override that only FILLS a hook its base class documents needs no docstring:
  `render()`, `cssStates()`, a fallback's `build()`.
  - One that adds to the base's contract says what it adds:  `/** Disabled by its attribute, or by a disabled fieldset. */`.
  - The base class documents each hook once (epic `wwod-spell-ui`, Q3).
- Likewise these are documented once, with why they're static, on `UIComponent` / `NativeFallback`:
  - `@proto static vocabulary` / `vocabularies` / `degraded`
  - `@protoMerged static elementSetup`:  its keys, on `ElementSetup`

## Functions & types

As WWOD §9, plus:

- A SET of related values (close reasons, key names, positions, modes) is a const array + type:
  `ToastCloseReasons` + `ToastCloseReason`.
- A single vocabulary word (a class word, a part name) stays a named ALL-CAPS constant,
  under a `// ##` group in its types file (epic `wwod-spell-ui`, Q2).
- A PLATFORM string is API, not data:  write it inline.
  - TypeScript checks many of them (WWOD §9 › "Named string constants + `typeof` types").
  - No `UIT.ARIA_LABEL`, no `RESET` (Owen, 2026-10-08, epic `wwod-spell-ui` P17).
  - Platform strings are:
    - HTML attribute names and values:  `"aria-label"`, `"tabindex"`, `"true"`, `"reset"`
    - ARIA roles and states:  `role="list"`, `aria-current="page"`
    - DOM event types (`"click"`, `"focusout"`), tag names (`"div"`, `"slot"`)
    - pseudo-classes (`":popover-open"`), platform CSS property names (`"anchor-name"`)
- Still constants:  our own vocabulary names (`ui-*` attributes, events, parts, slots, states),
  Fomantic class words, tokens, data keys.
  - A word that is both is inline where it's the platform's, a constant where it's ours.
    `"vertical"`:  `aria-orientation="vertical"`, but the toast's `VERTICAL` class word.
  - Key names (`UIT.Key.enter`) stay one map (epic `wwod-spell-ui`, P2).
- A MAP of words or tokens is a PascalCase const object (WWOD §9 › "Const object + `keyof typeof`").
  - `UIT.PusherTokens.dimmed`, `UIT.TransitionCommands.show`
  - a shared vocabulary table too (`...UIT.SourceAttributes`)
  - A frozen pair stays ALL-CAPS:  `UIT.TABLE_SORT_OPT_OUT`, WWOD §9's frozen singletons
    (epic `wwod-spell-ui`, J12, undoing J50's churn-only keep).
- Values are English where they're only ours (`"file protocol"`).
  - Values a page or CSS reads keep their published spelling:
    an event's `detail`, `data-ui-animation`, a vocabulary's attribute values.
- `null` only at platform boundaries:  `getAttribute()`, `setFormValue()`, `useContext`'s default.
  - Everything of ours is `undefined` (epic `wwod-spell-ui`, Q9).

## Classes

As WWOD §12, plus:

- A class setting lives WITH ITS PROPERTY GROUP:
  its `declare` and its `@proto static` default side by side, in the `////` section of the code that uses it.
  - In `UIComponent`:  `elementSetup` under "Element setup", `vocabulary` under "Vocabulary".
  - Owen's "locate code near its siblings" (epic `wwod-spell-ui`, Q11),
    superseding "`@proto static` defaults at the TOP".
  - A subclass that only SETS settings (`@proto static vocabulary = ...`) still lists them first, before its members.
- Per-class settings of the custom element itself are keys of ONE setting, `elementSetup` (type `ElementSetup`).
  - Inherited key by key down the class chain, by `@protoMerged` (`spell/util`, as `E.protoMerged`).
  - Its keys:
    - style sheets, the `:state()`s that mirror an attribute
    - form control, focus, slots, part, DOM element class, fallback, unstyled first paint, constant ARIA
    - what each shared state does for it ("Shared states", above)
  - A subclass states only the keys it changes:

    ```ts
    @E.protoMerged static elementSetup = { styleSheets: { nag: nagCSS }, DOMElement: DOMNagElement } satisfies Partial<E.ElementSetup>
    ```

  - Each class's object is chained to its base class's (its prototype):  a key it doesn't state is read from there.
    - ONE object per class, so `Class.elementSetup` and `Class.prototype.elementSetup` are the same.
    - Read keys by name (`this.elementSetup.styleSheets`).
      A spread or `Object.keys()` of the whole object sees only its own class's keys.
  - A base class that others extend types its own as `Partial<E.ElementSetup>`:
    otherwise a subclass stating other keys fails TypeScript's check of the class's static side.
  - Every other class ends its literal with `satisfies Partial<E.ElementSetup>`.
    A misspelt key fails TypeScript, where an untyped literal would take it silently.
  - Only the top level is chained:  a subclass's `styleSheets` REPLACE its base's whole.
    Spread the base's to add to them:
    `styleSheets: { ...UISection.prototype.elementSetup.styleSheets, panel: panelCSS }`.
    - The same goes for `cssStates` and `aria`.
- `vocabulary` stays a setting of its own.
- Developer / debug switches (ALL-CAPS statics:  `UIComponent.ISOLATE_ERRORS`) stay at the top.
- Other statics go after the main methods.
- Constants go below the class (next bullet).
- Constants (epic `wwod-spell-ui`, Q18:  bundle size over WWOD §12's `static` constants):
  - Used by ONE class:  a module `const` (not exported) BELOW the class, with its other helpers (WWOD §8),
    each with its docstring.
    - Why:  a module `const` minifies to one letter;  a static's name (`t.LIST_SEPARATOR`) doesn't.
  - ABOVE the class only when something reads it while the class loads:  below, it'd hit the temporal dead zone.
    - a static initializer, a decorator argument, a static's computed key, a module `const` above
    - Say so in one line:  `// Above the class:  <static x> reads it while the class is defined`.
  - Used by SEVERAL files of the folder:  the folder's `.types.ts`.
  - Page-wide registries stay `private static readonly` + `static reset()`, as tests reset them
    (WWOD §15;  epic `wwod-spell-ui`, Q10).
  - Developer / debug switches stay ALL-CAPS statics at the top (`UIComponent.ISOLATE_ERRORS`).
  - A public static read from outside the class is API:  it stays.
  - Applies to `src/elements/`, `src/static/` and `src/runtime/` too, not only component folders.
- Render pieces of a component are private methods named for what they draw, no type word.
  - `thumb()`, not `renderThumb()` / `thumbElement()`.
  - WWOD §17's inner functions are for function components (epic `wwod-spell-ui`, Q12).
- A component reads close to English (Owen, 2026-10-06, epic `wwod-spell-ui` P14):
  - Its `////` sections are by PROPERTY or job, not by runtime phase.
    - A member's state, getter / setter, what's derived from it, its handlers and `@onChange` methods go together.
    - `UIComponent`:  "Readiness and style sheets", "Classes", "Disabled".
    - `LoadableComponent`:  "The text", "Loading", "Errors", "Saving".
  - The public API in code is getters / setters (`isDisabled`, `content`), not `getX()` / `setX()` functions.
    - A method only when it takes arguments (`hasContent(name)`),
      or is an action that sends an event (`save()`, `requestChange()`).
  - Booleans read as English:  `isDirty`, `isSaving`, `delegatesFocus`, `isAFormControl`.
  - Handlers and moment callbacks are `on...`:  `onMount()`, `onLoaded()`, `onError()`, `onFormReset()`.
  - The two event verbs are short:  `send()` an event, `on()` to listen.
- The constructor of `UIComponent` stays `(domElement, definition)`:
  `UIComponent.mount()` and the server render call it.

## Logging

As WWOD §19, EXCEPT the `Logger`:
`spell/util`'s would add bytes (and colours only Chrome's console draws) to every component bundle
(epic `wwod-spell-ui`, Q5).
Instead:

- Every console warning goes through `Warnings` (`spell/ui/util`):
  - `Warnings.warn(source, message, ...data)`:  for what the page's author must fix
  - `Warnings.devWarn(...)`:  advice, in development builds only
  - ONE format:  `[spell-ui] <source>:  <what happened>`, then the data.
  - NEVER a bare `console.warn`.
- The two `console.error`s:
  - `UIComponent`'s, when an element's render throws (WWOD §19 › "`console.*` is reserved for")
  - `<ui-root>`'s, when a component pack didn't load (`Warnings.error()`):  a whole set of tags is missing
- `src/tools/` and `scripts/` are node CLIs:  their output goes to `process.stdout` / `stderr`.

## Tests

As WWOD §20, plus:

- An element's tests describe as `describe("<ui-button> keyboard")`:  `ui`'s form of the call path.
- Helper classes use the call path (`describe("SliderScale.ratio()")`),
  and get their own test file, at their path under `tests/` (epic `wwod-spell-ui`, Q8).

## Out of scope for WWOD

- Generated files are never edited, only regenerated:
  - `site/_assets/`, `docs/__data/` (all but the hand-kept `pages.json5`)
  - `UIRoot.catalog.ts`
