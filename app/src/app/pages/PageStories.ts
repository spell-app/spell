import { SiteEdits } from "./SiteEdits"

/****************
 * ### `PageStories`
 * A page's STORIES, read from its file and written back (epic `mockup` P6, P17):  what the page must let people do,
 * kept with it for good, through the mockup and into the real site.
 * - Written in the page's own declaration, first in its body, one `<story>` tag each:  `<stories>` ... `</stories>`,
 *   which compiles to the page's `static stories`;  the running page draws nothing for them.
 * - A story is one piece of text:  its words, then a line `----` and its details, if it has some (epic `system-page` P6).
 *   - Read apart by `partsOf()`:  at its first `----` line, else at its first two blank lines, as stories were written
 *     before;  a later `----` is part of its details.
 *   - Written by `withStories()` the new way, every story of the block:  a page written the old way gets its `----`
 *     lines the next time its stories are written.
 * - Who a story is for, read from its words (`whoOf()`):  `As a fan, I want ...`, `Como fan, quiero ...`;
 *   the site editor groups the stories by it, the file's text unchanged.
 * - `<story "S1" done>`:  each numbered when it's first written, the number staying with it as stories move.
 * - Plain text in, text out, as `SiteEdits` is:  it loads no parser, so it's tested in node;
 *   the site editor applies the result as one step of the editor's history (`SiteWrites.changeStories()`).
 * - Static and instance-free on purpose:  it holds nothing, and every caller has its own text.
 ****************/
export class PageStories {
  /**
   * `stories` in groups, as the site editor's list draws them:  ungrouped, one group of them all;
   * grouped, one per user their words say they're for (`whoOf()`), in the order each first comes, the same however
   * capitalized, `heading` its lead as first written (`As a fan`);  those with none last, `heading` `""`.
   */
  static groupsOf(stories: readonly PageStory[], grouped: boolean): StoryGroup[] {
    if (!grouped) return [{ heading: "", stories: [...stories] }]
    const byUser = new Map<string, StoryGroup>()
    const others: PageStory[] = []
    for (const story of stories) {
      const user = PageStories.whoOf(PageStories.partsOf(story.text).words)
      if (!user) {
        others.push(story)
        continue
      }
      const group = byUser.get(user.key) ?? { heading: user.heading, stories: [] }
      group.stories.push(story)
      byUser.set(user.key, group)
    }
    return [...byUser.values(), ...(others.length ? [{ heading: "", stories: others }] : [])]
  }

  /**
   * `stories` with `story` moved to place `at` among `among`, the stories of its group (all of them, ungrouped):
   * the group's places in the whole list stay its own, its stories filling them in their new order, so a story never
   * leaves its group;  `undefined` when it doesn't move (already there, out of the group's range, not in it).
   */
  static movedWithin(
    stories: readonly PageStory[],
    story: PageStory,
    at: number,
    among: readonly PageStory[]
  ): PageStory[] | undefined {
    const from = among.indexOf(story)
    if (from < 0 || at === from || at < 0 || at >= among.length) return undefined
    const order = [...among]
    order.splice(from, 1)
    order.splice(at, 0, story)
    const next = order.values()
    return stories.map((each) => (among.includes(each) ? next.next().value! : each))
  }

  /** A new story for the group headed `heading`:  starting with its user's lead, `As a fan, `;  `""`:  empty. */
  static newIn(heading: string): PageStory {
    return PageStories.newStory(heading ? `${heading}, ` : "")
  }

  /**
   * Page `name`'s stories, as `text` has them;  `[]` for none written yet.
   * - `undefined` when `text` doesn't declare the page:  another file's, or another project's (a notebook a site
   *   imports), whose stories are written there.
   */
  static of(text: string, name: string): PageStory[] | undefined {
    const declared = SiteEdits.declarationOf(text, name)
    if (!declared) return undefined
    const block = PageStories.blockIn(text, declared)
    return block ? PageStories.parsed(block.inside) : []
  }

  /**
   * `text` with page `name`'s stories `stories`:  its block written, replaced, or taken out when `stories` is empty.
   * - A page written `a "x" is a page` gains its `:`.
   * - `language`:  whose words a new block is written in;  a block already there keeps its own.
   * - throws `TypeError` when `text` doesn't declare the page
   */
  static withStories(text: string, name: string, stories: readonly PageStory[], language: "en" | "es" = "en"): string {
    const declared = SiteEdits.declarationOf(text, name)
    if (!declared) {
      throw new TypeError(
        `PageStories.withStories():  this file doesn't declare "${name}";  its stories go where it's declared`
      )
    }
    const head = text.slice(declared.start, text.indexOf("\n", declared.start) + 1 || declared.end)
    const block = PageStories.blockIn(text, declared)
    const words = PageStories.wordsFor(language, block)
    const written = stories.length ? PageStories.blockText(words, stories) : ""
    if (block) return text.slice(0, block.span.start) + written + text.slice(block.span.end)
    if (!written) return text
    const headEnd = declared.start + head.length
    const firstLine = head.replace(/\r?\n$/, "")
    const withColon = firstLine.trimEnd().endsWith(":") ? firstLine : `${firstLine.trimEnd()}:`
    // code spell reads two raw-text blocks on lines next to each other as one:  a blank line before a `<markdown>`
    const apart = /^[ \t]+<(?:markdown|stories)>/.test(text.slice(headEnd)) ? "\n" : ""
    return text.slice(0, declared.start) + `${withColon}\n${written}${apart}` + text.slice(headEnd)
  }

  /** A new story:  its words, empty when just added, for the person to fill in;  its number comes when it's written. */
  static newStory(text: string): PageStory {
    return { text, done: false }
  }

  /**
   * A story's `text` read apart:  its words, and its details, `""` for none.
   * - At its first line of nothing but dashes, four or more (`----`);  else at its first two blank lines, the old form;
   *   else it's all words, its lines next to each other.
   */
  static partsOf(text: string): StoryParts {
    const rule = RULE_LINE.exec(text)
    const apart = rule ?? OLD_GAP.exec(text)
    if (!apart) return { words: text.trim(), details: "" }
    return { words: text.slice(0, apart.index).trim(), details: text.slice(apart.index + apart[0].length).trim() }
  }

  /** A story's text from its `words` and `details`:  a line `----` between them;  its words alone when it has none. */
  static joined(words: string, details: string): string {
    return details.trim() ? `${words.trim()}\n${RULE}\n${details.trim()}` : words.trim()
  }

  /**
   * Who a story's `words` say it's for:  `As a fan, I want ...` => `As a fan`, the `fan`'s, `I want ...` the rest.
   * - `As a`, `As an`, `As the`;  Spanish `Como`, with or without `un`, `una`, `el`, `la`;  up to the first comma.
   * - `key`:  the same user however capitalized, `As a Fan` and `As a fan`.
   * - `undefined` for words with no such lead:  `see every film`.
   */
  static whoOf(words: string): StoryUser | undefined {
    const lead = USER_LEAD.exec(words)
    if (!lead) return undefined
    return {
      heading: `${lead[1]}${lead[2]}`.replace(/\s+/g, " ").trim(),
      key: lead[2]!.trim().toLowerCase(),
      rest: words.slice(lead[0].length)
    }
  }

  /**
   * A story's words from its user's `heading` and the `rest` typed after it:  `As a fan, I want ...`.
   * - `rest` with a user's lead of its own is taken whole:  typing another user's lead moves the story to them.
   */
  static withUser(heading: string, rest: string): string {
    return PageStories.whoOf(rest) ? rest.trim() : `${heading}, ${rest.trim()}`.trim()
  }

  /** How many of `stories` are ticked off. */
  static doneIn(stories: readonly PageStory[]): number {
    return stories.filter((story) => story.done).length
  }

  ////////////////
  // ## Reading and writing the block
  ////////////////

  /** The stories block in declaration `declared` of `text`:  its lines, its tag, and what's between its tags. */
  private static blockIn(text: string, declared: { start: number; end: number }): StoriesBlock | undefined {
    const body = text.slice(declared.start, declared.end)
    const open = OPENER.exec(body)
    if (!open) return undefined
    const start = declared.start + open.index
    const indent = open[1]!
    const after = start + open[0].length
    const close = new RegExp(`^${indent}<\\/(?:${open[2]})?>[ \\t]*(?:\\r?\\n|$)`, "m")
    const rest = text.slice(after, declared.end)
    const closed = close.exec(rest)
    if (!closed) return undefined
    return {
      span: { start, end: after + closed.index + closed[0].length },
      tag: open[2]!,
      inside: rest.slice(0, closed.index)
    }
  }

  /** The stories between a block's tags. */
  private static parsed(inside: string): PageStory[] {
    return [...inside.matchAll(STORY)].map(([, , id, attributes, body]) => ({
      ...(id && { id }),
      text: unescaped(textOf(body!)),
      done: DONE.test(attributes!)
    }))
  }

  /**
   * How a block is written:  its tag, its closer, a story's tag and what says it's done.
   * - A block already there keeps its own words:  Spanish when its stories are `<historia>`s
   *   (its tag is `<stories>` in either language), or it's an older `<historias>`.
   */
  private static wordsFor(language: "en" | "es", block: StoriesBlock | undefined): BlockWords {
    const isSpanish = block ? /historias/.test(block.tag) || /<historia\b/.test(block.inside) : language === "es"
    const opener = block?.tag ?? "stories"
    return {
      opener,
      closer: `</${opener}>`,
      story: isSpanish ? "historia" : "story",
      done: isSpanish ? "hecha" : "done",
      idLetter: isSpanish ? "H" : "S"
    }
  }

  /** The block for `stories`, one tab in, each story two:  ready to put first in a page's body. */
  private static blockText(words: BlockWords, stories: readonly PageStory[]): string {
    const number = (id: string | undefined) => Number(/\d+$/.exec(id ?? "")?.[0] ?? 0)
    let last = Math.max(0, ...stories.map((story) => number(story.id)))
    const items = stories.map((story) => {
      const id = story.id ?? `${words.idLetter}${++last}`
      return PageStories.storyText(words, id, story)
    })
    return `\t<${words.opener}>\n${items.join("\n")}\n\t${words.closer}\n`
  }

  /** One story's tag:  on one line for words on one line, else its lines one tab further in, blank ones left blank. */
  private static storyText(words: BlockWords, id: string, { text, done }: PageStory): string {
    const opened = `\t\t<${words.story} "${id}"${done ? ` ${words.done}` : ""}>`
    const closed = `</${words.story}>`
    const { words: said, details } = PageStories.partsOf(text)
    const written = escaped(PageStories.joined(said, details))
    if (!written.includes("\n")) return `${opened}${written}${closed}`
    const lines = written.split("\n").map((line) => (line.trim() ? `\t\t\t${line}` : ""))
    return `${opened}\n${lines.join("\n")}\n\t\t${closed}`
  }
}

/** One story of a page:  what it must let people do. */
export type PageStory = {
  /** Its number, `S1`:  none until it's first written. */
  id?: string
  /** Its words:  `see a film's opening crawl`;  a line `----`, then its details, if it has some (`partsOf()`). */
  text: string
  /** Ticked off? */
  done: boolean
}

/** A story's text read apart (`PageStories.partsOf()`). */
export type StoryParts = {
  /** What it must let people do:  `As a fan, I want to see who's in a film`. */
  words: string
  /** What's under its `----`:  `- done when:  ...`;  `""` for none. */
  details: string
}

/** Stories under one heading (`PageStories.groupsOf()`):  a user's, or `""`, the rest. */
export type StoryGroup = { heading: string; stories: PageStory[] }

/** Who a story is for, from its words (`PageStories.whoOf()`). */
export type StoryUser = {
  /** Its lead as written, less its comma:  `As a fan`, `Como fan`. */
  heading: string
  /** The user, the same however capitalized:  `fan`. */
  key: string
  /** Its words after the lead and its comma:  `I want to see who's in a film`. */
  rest: string
}

/** A stories block in a page's declaration. */
type StoriesBlock = {
  /** Where it's written. */
  span: { start: number; end: number }
  /** Its tag:  `stories`, `spell-stories`, `encanto-historias`. */
  tag: string
  /** What's between its tags. */
  inside: string
}

/** How a stories block is written. */
type BlockWords = { opener: string; closer: string; story: string; done: string; idLetter: string }

/** A stories block's first line, in either form:  `\t<stories>`;  its indent, and its tag. */
const OPENER = /^([ \t]*)<(spell-stories|encanto-historias|historias|stories)>[ \t]*\r?\n/m

/** One `<story "S1" done>...</story>`:  its tag's word, its number, the rest of its tag, what's inside. */
const STORY = /<(story|historia)\b\s*(?:"([^"]*)")?([^>]*)>([^]*?)<\/\1>/g

/** The line between a story's words and its details, as written. */
const RULE = "----"

/** A line of nothing but dashes, four or more, spaces round them:  where a story's details start. */
const RULE_LINE = /\n[ \t]*-{4,}[ \t]*(?:\n|$)/

/** Two blank lines:  where a story written the old way has its details. */
const OLD_GAP = /\n[ \t]*\n[ \t]*\n/

/** A story's user's lead:  `As a fan, `, `Como fan, `;  its words, then who, up to the first comma. */
const USER_LEAD = /^(As\s+(?:an?|the)\s+|Como\s+(?:(?:un|una|el|la)\s+)?)([^,\n]+?)\s*,[ \t]*/i

/** What says a story is done. */
const DONE = /(?:^|\s)(?:done|hecha)(?:\s|$)/

/** A story's text from what's inside its tag:  the shared indent off its lines, no blank lines round it. */
function textOf(body: string): string {
  const lines = body.split("\n")
  const indents = lines.slice(1).flatMap((line) => (line.trim() ? [/^[ \t]*/.exec(line)![0].length] : []))
  const shared = indents.length ? Math.min(...indents) : 0
  return [lines[0]!, ...lines.slice(1).map((line) => line.slice(shared))].join("\n").trim()
}

/** `text` safe inside a tag:  a `</` of its own would close it. */
function escaped(text: string): string {
  return text.replaceAll("</", "&lt;/")
}

/** `text` as it was typed. */
function unescaped(text: string): string {
  return text.replaceAll("&lt;/", "</")
}
