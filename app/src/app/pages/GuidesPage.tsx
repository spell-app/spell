import { createEffect, createMemo, createSignal, Errored, For, Loading, Show } from "solid-js"
import { useNavigate, type RouteSectionProps } from "@solidjs/router"

import { AddressRoutes } from "spell/util/AddressRoutes"
import { appTexts } from "spell/app/app/ui/AppTexts"
import { SPACES } from "spell/app/spaces"
import { Actions, on, SpellPage } from "spell/app/app/solid"
import { LazyPiece } from "spell/app/app/solid/LazyPiece"
import { GUIDES_PAGE, guideUrlFor } from "./pages.types"
import {
  guideLinkFor,
  readGuideBody,
  readGuideList,
  startHereLine,
  type Audience,
  type GuideList,
  type GuideTopic,
  type ShippedGuide
} from "./GuideList"
import { ProjectCards } from "./ProjectChooser"

import "./GuidesPage.css"

/****************
 * ### `<GuidesPage>`
 * The guides that ship with Spell, read in the app (epic `epic-engine` P79):
 * `/guides` lists them, `/guides/<path>` shows one (`/guides/data/data.html`).
 * - The list:  "Start here" first, in its order (a chapter by its anchor:  Views, in The Spell Language);
 *   then a section per topic of the guides for people making things, in the topics' order (the overview's groups);
 *   a topic with no guide yet among them, its one card opening the overview's section on it;
 *   then the programmers' guides, folded under their own heading, a section per topic;
 *   a search box over titles and descriptions above it all.
 * - Read from the INSTALLED `spell` package, through the app's server (`/api/guides/`, `appRoutes.ts`):
 *   its list, `guides.json5` (`epic guides index` writes it from each guide's head), and each page.
 * - One guide:  its page's body, shown in the app's own page and theme (`<GuideBody>`);  the epic pages' site header,
 *   comment button and editing are left out.
 * - The guides you open in the editor (Spell projects that teach by example, `@spell/guides`) are a topic of their
 *   own, after the makers' (`<ProjectCards>`, the home page's cards):  the home page shows only Start here.
 * - The epic plugin's guides are never here:  they ship with the plugin, in VS Code's Epic Docs tab.
 ****************/
export function GuidesPage(props: RouteSectionProps) {
  const path = () => (props.params.path as string | undefined)?.replace(/^\/+/, "") ?? ""
  return (
    <SpellPage id="GuidesPage" fillWindow scrolling>
      <div class="GuidesColumn">
        <Errored
          fallback={
            <ui-message class="GuidesMissing" state="negative">
              {appTexts.text("guidesMissing")}
            </ui-message>
          }
        >
          <Show when={path()} keyed fallback={<GuideIndex />}>
            {(shown) => <GuideBody path={shown} hash={props.location.hash} />}
          </Show>
        </Errored>
      </div>
    </SpellPage>
  )
}

/****************
 * ### `<GuideIndex>`
 * Every shipped guide:  Start here, the makers' topics, then the programmers' folded;  filtered by its search box.
 ****************/
function GuideIndex() {
  const list = createMemo(async () => readGuideList())
  const [search, setSearch] = createSignal("")
  const navigate = useNavigate()
  const shown = (guide: ShippedGuide) => matches(guide, search())
  // the makers' list holds the topics with no guide yet too, in their place
  const topicsOf = (audience: Audience) =>
    topics(
      list(),
      list().guides.filter((guide) => guide.audience === audience),
      audience === "makers"
    )
  onTitle(appTexts.text("guidesTitle"))
  return (
    <Loading fallback={<LazyPiece.Loading words="waitGuides" />}>
      <h1>{appTexts.text("guidesTitle")}</h1>
      <p class="GuidesLede">{appTexts.text("guidesLede")}</p>
      <ui-input
        class="GuidesSearch"
        type="search"
        icon="search"
        icon-position="left"
        aria-label={appTexts.text("guidesSearch")}
        placeholder={appTexts.text("guidesSearch")}
        ref={on<{ value: string }>("ui-typed", (event) => setSearch(event.detail.value))}
      />
      <Show when={!search()}>
        <ui-section id="start-here" label={appTexts.text("guidesStartHere")} dividing="">
          <ui-icon slot="icon" name="flag" />
          <ui-cards class="GuideCards" columns="3" doubling="" stackable="">
            <For each={list().startHere}>
              {(entry) => (
                <GuideCard
                  title={entry.title}
                  description={startHereLine(list(), entry)}
                  onOpen={() => navigate(guideUrlFor(entry.path, entry.anchor))}
                />
              )}
            </For>
          </ui-cards>
        </ui-section>
      </Show>
      <For each={topicsOf("makers")}>
        {(topic) => (
          <Show
            when={topic.guides.length}
            fallback={
              <Show when={!search()}>
                <NoGuideYet topic={topic} onOpen={(section) => navigate(sectionUrlFor(section))} />
              </Show>
            }
          >
            <TopicSection topic={topic} shown={shown} onOpen={(guide) => navigate(guideUrlFor(guide.path))} />
          </Show>
        )}
      </For>
      <Show when={!search()}>
        <ProjectCards
          id="project-guides"
          projectRoot={SPACES.SpellProjectRoot.guides}
          language="en"
          heading={appTexts.text("guidesInTheEditor")}
          line={appTexts.text("homeGuidesLine")}
          empty={appTexts.text("homeNoGuides")}
          create={<Actions.createGuide button appearance="basic" size="small" />}
          hideWhenNone
        />
      </Show>
      <ui-section
        id="for-programmers"
        label={appTexts.text("guidesForProgrammers")}
        collapsible=""
        dividing=""
        open={search() ? true : "false"}
      >
        <ui-icon slot="icon" name="code" />
        <For each={topicsOf("programmers")}>
          {(topic) => (
            <TopicSection topic={topic} shown={shown} onOpen={(guide) => navigate(guideUrlFor(guide.path))} />
          )}
        </For>
      </ui-section>
    </Loading>
  )
}

/****************
 * ### `<TopicSection>`
 * One topic's guides, as cards;  none while the search hides them all.
 ****************/
function TopicSection(props: {
  topic: Topic
  shown: (guide: ShippedGuide) => boolean
  onOpen: (guide: ShippedGuide) => void
}) {
  const guides = () => props.topic.guides.filter(props.shown)
  return (
    <Show when={guides().length}>
      <ui-section label={props.topic.name} dividing="">
        <ui-cards class="GuideCards" columns="3" doubling="" stackable="">
          <For each={guides()}>
            {(guide) => (
              <GuideCard title={guide.title} description={guide.description} onOpen={() => props.onOpen(guide)} />
            )}
          </For>
        </ui-cards>
      </ui-section>
    </Show>
  )
}

/****************
 * ### `<NoGuideYet>`
 * A topic no guide is under yet:  one card, opening the overview's section on it (epic `docs` P4).
 ****************/
function NoGuideYet(props: { topic: Topic; onOpen: (section: string) => void }) {
  return (
    <ui-section label={props.topic.name} dividing="">
      <ui-cards class="GuideCards" columns="3" doubling="" stackable="">
        <GuideCard
          title={appTexts.text("guidesNoneYet")}
          description={appTexts.text("guidesNoneYetLine")}
          onOpen={() => props.onOpen(props.topic.section!)}
        />
      </ui-cards>
    </ui-section>
  )
}

/****************
 * ### `<GuideCard>`
 * A guide's card:  its title and what it's about;  a click opens it.
 ****************/
function GuideCard(props: { title: string; description: string; onOpen: () => void }) {
  return (
    <ui-card class="GuideCard" link="" onClick={() => props.onOpen()}>
      <ui-content>
        <ui-header>{props.title}</ui-header>
        <ui-description>{props.description}</ui-description>
      </ui-content>
    </ui-card>
  )
}

/****************
 * ### `<GuideBody>`
 * One guide, its page's body in the app's page, working as it does on the docs site:
 * - its title and sections, its pictures and the pages it opens read from its files (`readGuideBody()`)
 * - its own look:  the stylesheets beside it, on a box for its page, its column and its `<main>`, with their classes
 * - its own behaviour:  the module scripts beside it, each imported once, its `attach(root)` called with this guide's
 *   box each time it's drawn (the overview's `card-dialogs.js`:  a card that flips into a dialog)
 * - links between guides opening here, every other link in a new tab;  `hash` (`#views`) scrolled to once it's drawn
 ****************/
function GuideBody(props: { path: string; hash: string }) {
  const navigate = useNavigate()
  const body = createMemo(async () => {
    const [read, guides] = await Promise.all([readGuideBody(props.path), shippedGuidePaths()])
    document.title = `${read.title} • ${appTexts.text("appName")}`
    return { ...read, guides }
  })
  let article: HTMLElement | undefined
  // once the body is in:  its own scripts attached to it
  createEffect(
    () => body().scripts,
    (scripts) => {
      if (article) attachGuideScripts(article, scripts)
    }
  )
  // once the body is in:  its chapter (`#views`) opened and scrolled to;  the hash read here, so a new one scrolls too
  createEffect(
    () => {
      body()
      return props.hash
    },
    (hash) => {
      if (article) scrollToHash(article, hash)
    }
  )
  return (
    <Loading fallback={<LazyPiece.Loading words="waitGuide" />}>
      <div class={`GuidePage ${body().classes.page}`}>
        <For each={body().styles}>{(href) => <link rel="stylesheet" href={href} />}</For>
        <div class={`GuideColumn ${body().classes.column}`}>
          <ui-button
            class="GuidesBack"
            appearance="basic"
            size="small"
            icon="arrow left"
            onClick={() => navigate(GUIDES_PAGE)}
          >
            {appTexts.text("guidesAll")}
          </ui-button>
          <article
            class={`GuideBody ${body().classes.main}`}
            innerHTML={body().html}
            ref={(element: HTMLElement) => (article = element)}
            onClick={(event) => followLink(event, navigate, body().guides)}
          />
        </div>
      </div>
    </Loading>
  )
}

/**
 * The shipped guides' paths (`guides/data/data.html`):  the pages a link opens here, not in a new tab;
 * `undefined` when the list won't load, and then every page under the guides opens here, as before.
 * - NEVER throws
 */
async function shippedGuidePaths(): Promise<Set<string> | undefined> {
  try {
    return new Set((await readGuideList()).guides.map((guide) => guide.path))
  } catch (error) {
    console.error("GuidesPage:  couldn't read the guides' list;  every guide link opens here", error)
    return undefined
  }
}

/**
 * Run a guide's own module scripts on `root`, its box in the app:  each imported once (the browser keeps a module),
 * then its `attach(root)` export called, every time the guide is drawn.
 * - A script without `attach()` runs only on its import, against the whole page.
 * - NEVER throws:  a script that fails is logged, the guide still reads.
 */
function attachGuideScripts(root: HTMLElement, scripts: string[]): void {
  for (const script of scripts)
    void (import(/* @vite-ignore */ script) as Promise<{ attach?: (root: ParentNode) => void }>)
      .then((module) => module.attach?.(root))
      .catch((error) => console.error(`GuidesPage:  the guide's script ${script} didn't run`, error))
}

/**
 * One topic's guides, in the list's order.
 * - `section`:  where the overview says what it holds;  a topic with no guides always has one
 */
type Topic = { name: string; guides: ShippedGuide[]; section?: string }

/**
 * Each topic of `guides`, with its guides in the list's order;  the topics in the list's order (the overview's groups),
 * a topic it doesn't name after them, by name.
 * - `withEmpty`:  the topics no guide at all is under, with none
 * - a list from before epic `docs` P4 names no topics:  the topics holding a Start here guide first, in Start here's
 *   order, then the rest by name
 */
function topics(list: GuideList, guides: ShippedGuide[], withEmpty: boolean): Topic[] {
  const byName = new Map<string, ShippedGuide[]>()
  for (const guide of guides) byName.set(guide.topic, [...(byName.get(guide.topic) ?? []), guide])
  const sections = new Map((list.topics ?? []).map((topic) => [topic.name, topic.section]))
  if (withEmpty) for (const topic of topicsWithoutGuides(list)) byName.set(topic.name, [])
  const order = (list.topics ?? []).map((topic) => topic.name)
  const rank = (name: string) => {
    if (order.length) return order.includes(name) ? order.indexOf(name) : Infinity
    const orders = list.startHere.filter((entry) => byName.get(name)!.some((guide) => guide.path === entry.path))
    return orders.length ? Math.min(...orders.map((entry) => entry.order)) : Infinity
  }
  return [...byName]
    .map(([name, guides]) => ({ name, guides, section: sections.get(name) }))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
}

/** The topics no guide is under yet, that say where the overview tells of them, in the list's order. */
function topicsWithoutGuides(list: GuideList): GuideTopic[] {
  const named = new Set(list.guides.map((guide) => guide.topic))
  return (list.topics ?? []).filter((topic) => topic.section && !named.has(topic.name))
}

/** A topic's section, `guides/overview/overview.html#accounts`, as the app's address of that guide's chapter. */
function sectionUrlFor(section: string): string {
  const [path, anchor] = section.split("#")
  return guideUrlFor(path!, anchor)
}

/** Whether `guide` matches what's typed in the search box:  every word in its title or description. */
function matches(guide: ShippedGuide, search: string): boolean {
  const text = `${guide.title} ${guide.description}`.toLowerCase()
  return search
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word))
}

/** Set the window's title while the list shows. */
function onTitle(title: string): void {
  document.title = `${title} • ${appTexts.text("appName")}`
}

/**
 * A click in a guide:  a link to another shipped guide opens it here;  a link within the page scrolls;
 * any other opens in a new tab.
 * - A shipped guide:  one of `guides` (`undefined`:  any page under the guides), by its docs-site address
 *   (`/guides/data/data.html`) or its file's (`/api/guides/data/data.html`, `readGuideBody()`'s);
 *   another page under the guides (a picture's interactive page) opens its file in a new tab
 * - Only a plain click (`AddressRoutes.linkClicked()`, the client routers' one test):  with a modifier key, the
 *   browser's own.
 */
function followLink(event: MouseEvent, navigate: (url: string) => void, guides: Set<string> | undefined): void {
  const clicked = AddressRoutes.linkClicked(event)
  if (!clicked) return
  const { link, href } = clicked
  const guide = guideLinkFor(href)
  if (href.startsWith("#")) {
    event.preventDefault()
    scrollToHash(link.closest("article") as HTMLElement, href)
  } else if (guide && (!guides || guides.has(guide.path))) {
    event.preventDefault()
    navigate(guideUrlFor(guide.path, guide.anchor))
  } else if (guide) {
    event.preventDefault()
    window.open(href.startsWith("/api/") ? href : `/api${href}`, "_blank")
  } else link.setAttribute("target", "_blank")
}

/** Scroll `article`'s element with id `hash` (`#views`) into view, its folded section opened. */
function scrollToHash(article: HTMLElement, hash: string): void {
  const id = decodeURIComponent(hash.replace(/^#/, ""))
  if (!id) return
  const target = article.querySelector(`[id="${CSS.escape(id)}"]`)
  if (!target) return
  if (target.tagName === "UI-SECTION") target.setAttribute("open", "true")
  target.scrollIntoView({ block: "start" })
}
