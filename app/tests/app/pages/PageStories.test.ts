import { describe, expect, test } from "vite-plus/test"

import { PageStories } from "spell/app/app/pages/PageStories"

/**
 * A page's stories (epic `mockup` P6, P17):  what it must let people do, `<story>` tags in its own declaration,
 * read and written back.
 */
describe("PageStories", () => {
  /** Two plain pages:  one with its stories, one with none. */
  const PAGES = [
    "film page is a page:",
    "\t<stories>",
    '\t\t<story "S1">see a film\'s opening crawl</story>',
    '\t\t<story "S2" done>',
    "\t\t\tAs a fan, I want to see who's in a film, so that I can find their other films",
    "",
    "",
    "\t\t\tDone when its people are listed, each a link",
    "\t\t</story>",
    "\t</stories>",
    "\tits film is a film",
    "",
    "films page is a page",
    ""
  ].join("\n")

  const FIRST = { id: "S1", text: "see a film's opening crawl", done: false }
  const SECOND = {
    id: "S2",
    text: "As a fan, I want to see who's in a film, so that I can find their other films\n\n\nDone when its people are listed, each a link",
    done: true
  }
  /** The second, as it's written back:  its `----` line in place of the two blank lines. */
  const SECOND_WRITTEN = { ...SECOND, text: SECOND.text.replace("\n\n\n", "\n----\n") }

  test("reads a page's stories:  its number, whether it's done, its one piece of text", () => {
    expect(PageStories.of(PAGES, "film page")).toEqual([FIRST, SECOND])
  })

  test("no stories yet;  no such page here", () => {
    expect(PageStories.of(PAGES, "films page")).toEqual([])
    expect(PageStories.of(PAGES, "planet page")).toBeUndefined()
  })

  test("writes them back the new way:  a story written with two blank lines gets its `----` line (Q17)", () => {
    const written = PageStories.withStories(PAGES, "film page", [FIRST, SECOND])
    expect(written).toBe(PAGES.replace("\n\n\n\t\t\tDone when", "\n\t\t\t----\n\t\t\tDone when"))
    expect(PageStories.of(written, "film page")).toEqual([FIRST, SECOND_WRITTEN])
    expect(PageStories.withStories(written, "film page", PageStories.of(written, "film page")!)).toBe(written)
  })

  describe("a story's words and details", () => {
    test("apart at a `----` line, four dashes or more, spaces round them", () => {
      expect(PageStories.partsOf("see a film\n----\n- done when:  it's listed")).toEqual({
        words: "see a film",
        details: "- done when:  it's listed"
      })
      expect(PageStories.partsOf("see a film\n  ------  \nlisted").details).toBe("listed")
    })

    test("the old form, two blank lines, reads the same;  none, or one blank line, is all words", () => {
      expect(PageStories.partsOf("see a film\n\n\nlisted")).toEqual({ words: "see a film", details: "listed" })
      expect(PageStories.partsOf("see a film")).toEqual({ words: "see a film", details: "" })
      expect(PageStories.partsOf("see a film\n- done when:  listed")).toEqual({
        words: "see a film\n- done when:  listed",
        details: ""
      })
      expect(PageStories.partsOf("see a film\n\nmore words").details).toBe("")
    })

    test("only the first `----` counts:  a later one, and paragraphs, are part of its details (Q18)", () => {
      expect(PageStories.partsOf("see a film\n----\none\n\ntwo\n----\nthree").details).toBe("one\n\ntwo\n----\nthree")
    })

    test("joined with a `----` line;  its words alone with no details", () => {
      expect(PageStories.joined("see a film", "listed")).toBe("see a film\n----\nlisted")
      expect(PageStories.joined("see a film", "  ")).toBe("see a film")
    })

    test("a story with no details stays on one line", () => {
      const text = PageStories.withStories(PAGES, "films page", [PageStories.newStory("see every film")])
      expect(text).toContain('\t\t<story "S1">see every film</story>\n')
    })
  })

  describe("who a story is for", () => {
    test("read from its lead:  `As a`, `As an`, `As the`, up to the first comma", () => {
      expect(PageStories.whoOf("As a fan, I want to see who's in a film")).toEqual({
        heading: "As a fan",
        key: "fan",
        rest: "I want to see who's in a film"
      })
      expect(PageStories.whoOf("As an admin, I want to hide a review")?.heading).toBe("As an admin")
      expect(PageStories.whoOf("As the owner, I want to close it")?.key).toBe("owner")
      expect(PageStories.whoOf("As a Fan, I want more")?.key).toBe("fan")
    })

    test("Spanish:  `Como`, with or without its article", () => {
      expect(PageStories.whoOf("Como fan, quiero ordenar las películas")).toEqual({
        heading: "Como fan",
        key: "fan",
        rest: "quiero ordenar las películas"
      })
      expect(PageStories.whoOf("Como una editora, quiero")?.key).toBe("editora")
    })

    test("no lead, no user", () => {
      expect(PageStories.whoOf("see every film, in the order they came out")).toBeUndefined()
      expect(PageStories.whoOf("Asa fan, x")).toBeUndefined()
    })

    test("written back whole;  another user's lead typed is taken as it is", () => {
      expect(PageStories.withUser("As a fan", "I want to sort them")).toBe("As a fan, I want to sort them")
      expect(PageStories.withUser("As a fan", "As an admin, I want to hide one")).toBe(
        "As an admin, I want to hide one"
      )
      expect(PageStories.withUser("As a fan", "")).toBe("As a fan,")
    })
  })

  test("ticks one off, and takes the block out when none are left", () => {
    const ticked = PageStories.withStories(PAGES, "film page", [{ ...FIRST, done: true }, SECOND])
    expect(ticked).toContain('<story "S1" done>')
    expect(PageStories.withStories(PAGES, "film page", [])).not.toContain("<stories>")
  })

  test("a story just added is numbered after the highest, and keeps its number as stories move", () => {
    const text = PageStories.withStories(PAGES, "film page", [SECOND, PageStories.newStory(""), FIRST])
    expect(PageStories.of(text, "film page")).toEqual([SECOND_WRITTEN, { id: "S3", text: "", done: false }, FIRST])
  })

  test("what would close its tag is kept safe, and comes back as typed", () => {
    const story = { id: "S1", text: "a </story> and a </> in it", done: false }
    const text = PageStories.withStories(PAGES, "films page", [story])
    expect(PageStories.of(text, "films page")).toEqual([story])
  })

  test("a page with no body yet gains its `:` to hold its first story", () => {
    const text = PageStories.withStories(PAGES, "films page", [PageStories.newStory("see every film")])
    expect(text).toContain('films page is a page:\n\t<stories>\n\t\t<story "S1">see every film</story>\n\t</stories>\n')
    expect(PageStories.of(text, "films page")).toEqual([{ id: "S1", text: "see every film", done: false }])
  })

  test("Spanish:  its own story tags, in a block that's new or already there", () => {
    const es = '"películas" es una página\n'
    const text = PageStories.withStories(es, "películas", [{ text: "verlas", done: true }], "es")
    expect(text).toBe(
      '"películas" es una página:\n\t<stories>\n\t\t<historia "H1" hecha>verlas</historia>\n\t</stories>\n'
    )
    expect(PageStories.of(text, "películas")).toEqual([{ id: "H1", text: "verlas", done: true }])
    const again = PageStories.withStories(text, "películas", [{ id: "H1", text: "verlas", done: false }])
    expect(again).toContain('\t\t<historia "H1">verlas</historia>\n')
  })

  test("a `<stories>` block first in the page's outline, its `:` added", () => {
    const code = ['a "films page" is a page', "", "galaxy guide is a site:", '\tit has a films page at "/films"', ""]
    const text = PageStories.withStories(code.join("\n"), "films page", [PageStories.newStory("see every film")])
    expect(text.split("\n").slice(0, 4)).toEqual([
      'a "films page" is a page:',
      "\t<stories>",
      '\t\t<story "S1">see every film</story>',
      "\t</stories>"
    ])
    expect(PageStories.of(text, "films page")).toEqual([{ id: "S1", text: "see every film", done: false }])
  })

  test("a blank line keeps the stories apart from a `<markdown>` under them", () => {
    const code = 'a "films page" is a page:\n\t<markdown>\n\t\tEvery film.\n\t</markdown>\n'
    expect(PageStories.withStories(code, "films page", [PageStories.newStory("see every film")])).toBe(
      'a "films page" is a page:\n\t<stories>\n\t\t<story "S1">see every film</story>\n\t</stories>\n\n\t<markdown>\n\t\tEvery film.\n\t</markdown>\n'
    )
  })

  test("a page this file doesn't declare:  its stories are written where it is", () => {
    expect(() => PageStories.withStories(PAGES, "planet page", [])).toThrow(TypeError)
  })

  describe("grouped by user, as the site editor's list draws them (epic `system-page` P6)", () => {
    const story = (text: string) => PageStories.newStory(text)
    const crawl = story("see a film's opening crawl")
    const cast = story("As a fan, I want to see who's in a film")
    const order = story("As a teacher, I want to show the films in order")
    const again = story("as a Fan, I want to see a film's planets")
    const LIST = [crawl, cast, order, again]
    const headings = (grouped: boolean) => PageStories.groupsOf(LIST, grouped).map(({ heading }) => heading)

    test("ungrouped:  one group of them all, as written", () => {
      expect(PageStories.groupsOf(LIST, false)).toEqual([{ heading: "", stories: LIST }])
    })

    test("a group per user, in the order each first comes, the same however capitalized;  Other stories last", () => {
      expect(headings(true)).toEqual(["As a fan", "As a teacher", ""])
      const [fans, teachers, others] = PageStories.groupsOf(LIST, true)
      expect(fans!.stories).toEqual([cast, again])
      expect(teachers!.stories).toEqual([order])
      expect(others!.stories).toEqual([crawl])
      // none for anyone:  no Other stories group either
      expect(PageStories.groupsOf([cast, order], true).map(({ heading }) => heading)).toEqual([
        "As a fan",
        "As a teacher"
      ])
    })

    test("a story moved stays in its group:  the group's places in the whole list stay its own", () => {
      const fans = PageStories.groupsOf(LIST, true)[0]!.stories
      expect(PageStories.movedWithin(LIST, again, 0, fans)).toEqual([crawl, again, order, cast])
      // ungrouped, anywhere in the list
      expect(PageStories.movedWithin(LIST, crawl, 2, LIST)).toEqual([cast, order, crawl, again])
      // where it is already, out of its group's range, or not in it:  no move
      expect(PageStories.movedWithin(LIST, again, 1, fans)).toBeUndefined()
      expect(PageStories.movedWithin(LIST, again, 2, fans)).toBeUndefined()
      expect(PageStories.movedWithin(LIST, crawl, 0, fans)).toBeUndefined()
    })

    test("Add a story in a group starts with its user;  under the list, empty", () => {
      expect(PageStories.newIn("As a fan")).toEqual({ text: "As a fan, ", done: false })
      expect(PageStories.whoOf(PageStories.newIn("As a fan").text)?.key).toBe("fan")
      expect(PageStories.newIn("")).toEqual({ text: "", done: false })
    })
  })
})
