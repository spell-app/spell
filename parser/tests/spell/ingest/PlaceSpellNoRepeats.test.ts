import { describe, expect, it } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { mergedSpell, type SpellLine, type SpellParts } from "spell/parser/spell/ingest/PlaceSpell"

/**
 * `spell place update` never writes a line again that the file says already in other words:  an older form's
 * (`to publish a post is at` for `, patch to`), a person's (their own id line), or a brace by another name
 * (`{post's id}`, `{post_id}` for `{id}`).
 */

// the language loads first:  `PlaceSpell` reads its rules as it loads
void SP

const HEADER = 'blog is a web server at "https://blog.test"'
const unused = () => false

/** A blog's parts:  its posts' lines, then its comments'. */
function parts(posts: SpellLine[], comments: SpellLine[] = []): SpellParts {
  return {
    header: HEADER,
    placeLines: [],
    types: [
      { collection: "posts", header: 'a "post" is a thing', lines: posts },
      { collection: "comments", header: 'a "comment" is a thing', lines: comments }
    ]
  }
}

/** The blog's file:  its posts' lines, then its comments'. */
function file(posts: string[], comments: string[] = []): string {
  return [
    HEADER,
    "",
    'a "post" is a thing',
    ...posts.map((line) => `\t${line}`),
    "",
    'a "comment" is a thing',
    ...comments.map((line) => `\t${line}`),
    ""
  ].join("\n")
}

const POSTS_AT: SpellLine = { key: "at:posts", text: 'it is loaded from "/posts"' }
const TITLE: SpellLine = { key: "field:posts:title", text: 'its "title" is text' }

describe("mergedSpell(), a line the file says already", () => {
  it("adds no action the file has in an older form, and says yours stays", () => {
    const text = file(['it is loaded from "/posts"', 'to publish a post is at "/posts/{id}/publish"'])
    const after = parts([
      POSTS_AT,
      { key: "action:posts:publish", text: 'to publish a post, patch to "/posts/{id}/publish"' }
    ])
    const { text: merged, couldnt } = mergedSpell(text, parts([POSTS_AT]), after, unused)
    expect(merged).toBe(text)
    expect(couldnt).toEqual([
      'It would add "to publish a post, patch to "/posts/{id}/publish"", but your line says that already, so yours stays:  to publish a post is at "/posts/{id}/publish"'
    ])
  })

  it("puts the tool's own action, in an older version's words, in today's", () => {
    const old = 'to publish a post is at "/posts/{id}/publish"'
    const text = file(['it is loaded from "/posts"', old])
    const today = 'to publish a post, patch to "/posts/{id}/publish"'
    const after = parts([POSTS_AT, { key: "action:posts:publish", text: today }])
    const { text: merged, changed } = mergedSpell(text, parts([POSTS_AT]), after, unused, [`\t${old}`])
    expect(merged).toBe(file(['it is loaded from "/posts"', today]))
    expect(changed).toEqual([`In today's words:  ${today}`])
  })

  it("adds no action whose brace names its id another way, and says nothing", () => {
    const text = file(['it is loaded from "/posts"', 'to pin a post is at "/posts/{post_id}/pin"'])
    const after = parts([POSTS_AT, { key: "action:posts:pin", text: 'to pin a post is at "/posts/{id}/pin"' }])
    const merge = mergedSpell(text, parts([POSTS_AT]), after, unused)
    expect(merge).toEqual({ text, changed: [], couldnt: [] })
  })

  it("adds no address the list's own line says with its owner's brace", () => {
    const text = file(['it is loaded from "/posts"'], ['it is loaded from "/posts/{post\'s id}/comments"'])
    const after = parts([POSTS_AT], [{ key: "at:comments", text: 'it is loaded from "/posts/{id}/comments"' }])
    const merge = mergedSpell(text, parts([POSTS_AT]), after, unused)
    expect(merge).toEqual({ text, changed: [], couldnt: [] })
  })

  it("adds no address its owner says, and keeps where its things live", () => {
    const text = file(
      ['it is loaded from "/posts"', 'its comments are loaded from "/posts/{id}/comments"'],
      ["it lives in blog", 'its "body" is text']
    )
    const body: SpellLine = { key: "field:comments:body", text: 'its "body" is text' }
    const before = parts([POSTS_AT], [{ key: "lives:comments", text: "it lives in blog" }, body])
    const after = parts([POSTS_AT], [{ key: "at:comments", text: 'it is loaded from "/posts/{id}/comments"' }, body])
    const merge = mergedSpell(text, before, after, unused)
    expect(merge).toEqual({ text, changed: [], couldnt: [] })
  })

  it("adds no address to its owner's line for a list another line says already", () => {
    const comments = 'its "comments" is a list of comments'
    const text = file(['it is loaded from "/posts"', 'its comments are loaded from "/posts/{id}/comments"', comments])
    const before = parts([POSTS_AT, { key: "under:posts:comments", text: comments }])
    const after = parts([
      POSTS_AT,
      { key: "under:posts:comments", text: `${comments}, loaded from "/posts/{id}/comments"` }
    ])
    expect(mergedSpell(text, before, after, unused, [`\t${comments}`])).toEqual({ text, changed: [], couldnt: [] })
  })

  it("adds no line asking for it by a name spelled with dashes for underscores", () => {
    const text = file(['it is loaded from "/posts"', "it is asked for by its author-id"])
    const after = parts([POSTS_AT, { key: "asked:posts", text: "it is asked for by its author_id" }])
    expect(mergedSpell(text, parts([POSTS_AT]), after, unused)).toEqual({ text, changed: [], couldnt: [] })
  })

  it("adds no id beside a person's own id line, and says theirs stays", () => {
    const text = file(['it is loaded from "/posts"', 'its id is its "slug"', "\t\t// By hand:  its address takes it"])
    const after = parts([POSTS_AT, { key: "id:posts", text: 'its id is its "url"' }])
    const { text: merged, couldnt } = mergedSpell(text, parts([POSTS_AT]), after, unused)
    expect(merged).toBe(text)
    expect(couldnt).toEqual([
      'It would add "its id is its "url"", but your line says that already, so yours stays:  its id is its "slug"'
    ])
  })

  it("adds no mark over an action the file has already", () => {
    const action = 'to add tags to a post is at "/posts/{id}/tags"'
    const text = file(['it is loaded from "/posts"', action])
    const after = parts([
      POSTS_AT,
      {
        key: "check:action:posts:tags",
        text: "// CHECK ME:  named for its address's last word:  a verb chosen for it"
      },
      { key: "action:posts:tags", text: action }
    ])
    expect(mergedSpell(text, parts([POSTS_AT]), after, unused)).toEqual({ text, changed: [], couldnt: [] })
  })

  it("still adds a line the file doesn't say, and a list's new address first in its block", () => {
    const text = file(['it is loaded from "/posts"', 'its "title" is text'], ["it lives in blog", 'its "body" is text'])
    const body: SpellLine = { key: "field:comments:body", text: 'its "body" is text' }
    const before = parts([POSTS_AT, TITLE], [{ key: "lives:comments", text: "it lives in blog" }, body])
    const after = parts(
      [POSTS_AT, TITLE, { key: "action:posts:publish", text: 'to publish a post, patch to "/posts/{id}/publish"' }],
      [{ key: "at:comments", text: 'it is loaded from "/comments"' }, body]
    )
    const { text: merged } = mergedSpell(text, before, after, unused)
    expect(merged).toBe(
      file(
        ['it is loaded from "/posts"', 'its "title" is text', 'to publish a post, patch to "/posts/{id}/publish"'],
        ['it is loaded from "/comments"', 'its "body" is text']
      )
    )
  })
})
