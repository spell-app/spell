import { withoutAccents } from "spell/util"
import { tableItemPlaces } from "spell/util/tableItemPlaces"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"

/**
 * Code spell's TWIN of a page's head, or of a tag its body draws with:  the line it reads as.
 * - A page file is read by spell's own rules:  each tag line is made into its twin's tokens, which `BlockLine`
 *   parses as the code-spell line would.
 *   - `"counter notebook" is a notebook page` reads as `counter notebook is a page :`, its body as
 *     `- to draw it :` and the drawing:  see `drawnPage()`
 *   - `<if it is done>` reads as `if it is done`;  `<for film in its films loading="Wait">` as `for film in its films`,
 *     with `while waiting :` after its body
 * - So a page compiles to exactly what its code-spell twin does:  the same rule parses it, makes the same match,
 *   the same AST.  Nothing is written as text in between.
 * - The twin's words are the language's (`SP.PageTwinWords`);  its other tokens are the file's own,
 *   where they sit:  the page's name, a tag's phrase and attribute values (`SP.PageTagToken`), its body.
 *   - Its own words take the tag's place:  `isSynthetic()`, with no text of their own in the file.
 * - Reads only tokens:  `SP.PageTokenizer` made them, and noted what's wrong (`SP.pageErrorOf()`).
 * - Never a scope:  it's the same whatever has been declared, so a scan before parsing can read it (`skeletonOf()`).
 */
export class PageTwin {
  /**
   * The twin of `line`, if it starts with a page's tag:  its line, and the body it takes.
   * - `next`:  the item after it, its indented block if it has one.
   */
  static of(scope: P.Scope, line: P.LineToken, next: P.Token | undefined): PageTwinLine | undefined {
    if (!SP.isPageTag(line.tokens[0])) return undefined
    const parser = scope.parser as SP.SpellParser | undefined
    return PageTwin.for(SP.Language.of(scope), parser, line, next)
  }

  /**
   * The twin of `line`, read by `parser` (a page parser:  its language's), with no scope:  see `of()`.
   * - For colouring a page a line at a time (the app's `SpellTokensProvider`).
   */
  static lineOf(line: P.LineToken, next: P.Token | undefined, parser: SP.SpellParser): PageTwinLine | undefined {
    return PageTwin.for(parser.language ?? SP.Language.default, parser, line, next)
  }

  /** The twin of `line`, read in `language` by `parser`:  see `of()`. */
  private static for(
    language: SP.Language,
    parser: SP.SpellParser | undefined,
    line: P.LineToken,
    next: P.Token | undefined
  ): PageTwinLine | undefined {
    const [head] = line.tokens
    if (!SP.isPageTag(head)) return undefined
    const words = (language.words.page ?? SP.Language.default.words.page!).twins
    const spell = parser?.spellTokenizer ?? SP.spellParser.spellTokenizer
    return new PageTwin(language, spell, words, line, head, next instanceof P.BlockToken ? next : undefined).make()
  }

  /**
   * Page file `text` as a scan BEFORE it's parsed reads it:  each page's head as its twin, `counter notebook is a
   * page :`, its body left out;  every other line as written.
   * - So a page file's types and methods are known ahead, as a plain file's are:
   *   `SpellParser.declaredTypes()`, `declaredMethods()` read this instead.
   * - A page's body only draws:  it declares nothing.
   */
  static skeletonOf(text: string, parser: SP.SpellParser): string {
    const language = parser.language ?? SP.Language.default
    const words = language.words.page ?? SP.Language.default.words.page!
    const head = new RegExp(words.plainPage.source, "iu")
    const lines: string[] = []
    let inPage = false
    for (const line of text.split("\n")) {
      const name = head.exec(line)?.groups?.name
      if (name) {
        lines.push(words.twins.page.replace("{words}", SP.plainPartName(name)))
        inPage = true
        continue
      }
      // its body:  every line indented under it, and the blank lines between
      if (inPage && (!line.trim() || /^\s/.test(line))) continue
      inPage = false
      lines.push(line)
    }
    return lines.join("\n")
  }

  /**
   * Parse errors for what the page tokenizer noted wrong on `line`'s tokens, each over its token.
   * - A tag's head, a closer, the first token of a line indented less than its tag's body ...
   */
  static errorsIn(scope: P.Scope, line: P.LineToken): P.Match[] {
    const errors: P.Match[] = []
    for (const token of line.tokens) {
      const message = SP.pageErrorOf(token)
      if (message) errors.push(SP.spellParser.createParseError(scope, [token], message))
      // what's wrong in its body, each over its own token:  a list table's cell, on the cell's line
      for (const inner of SP.pageErrorsWithin(token))
        errors.push(SP.spellParser.createParseError(scope, [inner], SP.pageErrorOf(inner)!))
    }
    return errors
  }

  /** Is `token` one of a twin's own words, standing in a tag's place with no text of its own? */
  static isSynthetic(token: P.Token): boolean {
    return !!(token.record as { synthetic?: boolean }).synthetic
  }

  /** The tag's head. */
  readonly tag: SP.PageTag

  private constructor(
    readonly language: SP.Language,
    readonly spell: P.Tokenizer,
    readonly words: SP.PageTwinWords,
    readonly line: P.LineToken,
    readonly head: SP.PageTagToken,
    readonly block: P.BlockToken | undefined
  ) {
    this.tag = head.tag
  }

  /** The twin. */
  private make(): PageTwinLine {
    if (this.tag.category === "page") return this.drawnPage()
    // a block of code is unwrapped as it's read:  its head never reaches here
    if (this.tag.category !== "control") return { line: this.line, takesNextItem: !!this.block, skipped: true }
    const table = this.tableHead()
    const riders = this.forLines(table?.head)
    const words = this.expand(this.words.controls[this.tag.kind] ?? "{phrase}")
    const twin = this.lineAndBlock(words, riders, table ? table.body : this.block)
    return riders.length ? { ...twin, riders: riders.length } : twin
  }

  ////////////////
  // ## A page
  ////////////////

  /**
   * A page:  its line is `counter notebook is a page :`, and its body is its drawing, `- to draw it :`, in order:
   * - markup, `<section>`, `<example "one counter">`, as written
   * - each run of prose as a `<markdown>` block
   * - its tags, `<if>`, `<for>`, as their twins
   * - Its sections draw as the docs pages' do, sticky and foldable (epic `notebook` P3, J1):
   *   - each `##` heading and what follows it, a `<section>` the twin makes:  see `markdownLines()`, `gatherSections()`
   *   - each `<section label="...">` written at its top level, with the same look:  see `withSectionLook()`
   * - `locked`:  a line before its drawing, `- its lock is locked`.
   */
  private drawnPage(): PageTwinLine {
    const drawing: Array<P.LineToken | P.BlockToken> = []
    let prose: Array<SP.PageProseToken | null> = []
    const endProse = () => {
      drawing.push(...this.markdownLines(prose))
      prose = []
    }
    for (const item of this.block?.tokens ?? []) {
      if (item instanceof P.BlockToken) {
        drawing.push(item)
        continue
      }
      if (!(item instanceof P.LineToken)) continue
      const [first] = item.tokens
      if (first instanceof SP.PageProseToken && item.tokens.length === 1) {
        prose.push(first)
        continue
      }
      // a blank line:  inside a run of prose, part of it
      if (!first) {
        if (prose.length) prose.push(null)
        continue
      }
      endProse()
      // a closer in the drawing (an `<html>` block's) compiles to nothing:  left out, so the markup around it joins;
      // one that closes nothing stays, to say so
      if (first instanceof SP.PageCloserToken && item.tokens.length === 1 && !SP.pageErrorOf(first)) continue
      drawing.push(item)
    }
    endProse()
    this.withSectionLook(drawing)
    this.gatherSections(drawing)
    const indent = this.block?.indent ?? (this.line.indent ?? 0) + 1
    const lineOf = (tokens: P.Token[]) =>
      new P.LineToken({ start: this.head.start, line: this.head.line, ch: this.head.ch, indent, tokens })
    const items: Array<P.LineToken | P.BlockToken> = []
    if (this.tag.attributes.some((attribute) => attribute.name === "locked"))
      items.push(lineOf([this.bullet(), ...this.expand(this.words.pageLocked)]))
    if (drawing.length) {
      items.push(lineOf([this.bullet(), ...this.expand(this.words.draw)]))
      PageTwin.joinMarkup(drawing)
      const [first] = drawing
      items.push(
        new P.BlockToken({ start: first!.start, line: first!.line, ch: first!.ch, indent: indent + 1, tokens: drawing })
      )
    }
    const line = new P.LineToken({ ...this.line.record, tokens: this.expand(this.words.page) })
    if (!items.length) return { line, takesNextItem: !!this.block, swallowsNextItem: !!this.block }
    const body = new P.BlockToken({
      start: this.block?.start ?? this.head.start,
      line: this.block?.line ?? this.head.line,
      ch: this.block?.ch ?? this.head.ch,
      indent,
      tokens: items
    })
    return { line, body, takesNextItem: !!this.block }
  }

  /**
   * `lines` with each run of lines holding only markup joined into ONE line, an implicit fragment:
   * the drawing is those elements side by side, as code spell's tokenizer joins the elements on lines one after
   * another (`P.Tokenizer.matchJSXElements()`).
   * - A `<markdown>` block or an `<example>` is then a child of the fragment, read as one (`jsxChild`).
   * - SIDE EFFECT:  changes `lines` in place.
   */
  private static joinMarkup(lines: Array<P.LineToken | P.BlockToken>) {
    for (let index = 0; index < lines.length; index++) {
      let end = index
      while (isMarkupLine(lines[end])) {
        end++
        // a comment line between two lines of markup (`<!-- ... -->`, `//`) is part of the run, and draws nothing
        let after = end
        while (isCommentLine(lines[after])) after++
        if (after > end && isMarkupLine(lines[after])) end = after
      }
      if (end - index < 2) continue
      const run = (lines.slice(index, end) as P.LineToken[]).filter((line) => !isCommentLine(line))
      const children = run.flatMap((line) => line.tokens.flatMap(childrenOf))
      const [first] = run
      const fragment = new P.JSXFragmentToken({ start: first!.start, raw: "", children, isImplicit: true })
      lines.splice(index, end - index, new P.LineToken({ ...first!.record, tokens: [fragment] }))
    }
  }

  /**
   * A run of a page's `prose` as `<markdown>` blocks, a line each:  a new one at each `##` heading.
   * - Each block stands where its first line is, its text the lines as written, less their indent.
   * - A `##` heading's run is a SECTION of the page (epic `notebook` P3, J1):
   *   a `<section>` labelled with the heading, holding the rest of the run's block (`sectionFor()`).
   *   - Its heading isn't in the block too:  the section's title shows it.
   *   - `gatherSections()` then moves the markup after it into it.
   */
  private markdownLines(prose: Array<SP.PageProseToken | null>): P.LineToken[] {
    const runs: Array<Array<SP.PageProseToken | null>> = []
    for (const token of prose) {
      if (!runs.length || (token && HEADING.test(`${token.value}`))) runs.push([])
      runs.at(-1)!.push(token)
    }
    const indent = (this.block?.indent ?? 1) + 1
    return runs.flatMap((run) => {
      while (run.length && !run.at(-1)) run.pop()
      const [first] = run
      if (!first) return []
      const lineOf = (token: P.Token) =>
        new P.LineToken({ start: first.start, line: first.line, ch: first.ch, indent, tokens: [token] })
      const heading = HEADING.exec(`${first.value}`)
      if (!heading) return [lineOf(PageTwin.markdownOf(run))]
      // the rest of its run:  from its first line after the heading with text
      const rest = run.slice(1)
      while (rest.length && !rest[0]) rest.shift()
      const block = rest.length ? [PageTwin.markdownOf(rest)] : []
      return [lineOf(this.sectionFor(heading[1]!.trim(), first, block))]
    })
  }

  /**
   * `run`, lines of prose, as ONE `<markdown>` block standing where its first line is.
   * - Its line and column are its first line's:  so what it draws is marked as written there, as a tag is
   *   (`P.SourceMarks`), and the editor can pick it, move it and delete it (epic `notebook` P5).
   */
  private static markdownOf(run: Array<SP.PageProseToken | null>): P.JSXElementToken {
    const first = run[0]!
    // each line as written, less the indent its run's first line has:  a nested list stays nested
    const indentOf = (token: SP.PageProseToken) => "  ".repeat(Math.max(0, (token.ch ?? 0) - (first.ch ?? 0)))
    const text = run.map((token) => (token ? indentOf(token) + `${token.value}` : "")).join("\n")
    const end = run.at(-1)!.end
    return new P.JSXElementToken({
      tagName: MARKDOWN,
      start: first.start,
      line: first.line,
      ch: first.ch,
      raw: text,
      children: [
        new P.JSXTextToken({ value: text, raw: text, start: first.start }) as unknown as P.JSXElementToken,
        new P.JSXEndTagToken({ raw: `</${MARKDOWN}>`, tagName: MARKDOWN, start: end }) as unknown as P.JSXElementToken
      ]
    })
  }

  ////////////////
  // ## A page's sections
  ////////////////

  /**
   * The section a `##` heading starts, `heading` its text, holding `children`:
   * `<section label="Try it" sticky="stack" collapsible dividing level="2">`,
   * in the language's words (`SP.PageTwinWords.pageSection`).
   * - Its own tokens stand at the heading (`at`), with no text of their own in the file:  `isSynthetic()`.
   *   So its source mark is the heading's line;  each child keeps its own.
   * - Its label is the heading as written, but:
   *   - its `[`s and `]`s doubled:  an attribute's `[name]` is a fill-in
   *   - its `"`s curly, `“...”`:  markup's attribute text has no escape for its own quote
   */
  private sectionFor(heading: string, at: P.Token, children: P.Token[]): P.JSXElementToken {
    const { tag, label } = this.words.pageSection
    const text = heading
      .replace(/[[\]]/g, "$&$&")
      .replace(/"([^"]*)"/g, "“$1”")
      .replace(/"/g, "”")
    const quoted = `"${text}"`
    const closer = new P.JSXEndTagToken({ raw: `</${tag}>`, tagName: tag, start: at.end })
    const section = new P.JSXElementToken({
      tagName: tag,
      start: at.start,
      line: at.line,
      ch: at.ch,
      raw: "",
      attributes: [PageTwin.attributeAt(at.start, label, quoted), ...this.sectionLook(at.start)],
      children: [...children, closer] as P.JSXElementToken[],
      synthetic: true
    } as P.JSXElementTokenProps)
    SECTIONS_MADE.add(section)
    return section
  }

  /** The section look's attributes, each standing at `start`, but those `said` already. */
  private sectionLook(start: number, said: ReadonlySet<string> = new Set()): P.JSXAttributeToken[] {
    return Object.entries(this.words.pageSection.defaults)
      .filter(([name]) => !said.has(name))
      .map(([name, value]) => PageTwin.attributeAt(start, name, value === true ? undefined : `"${value}"`))
  }

  /**
   * `drawing` with each section a `##` heading started (`sectionFor()`) holding the markup after it:
   * its elements, `<example>`s and comments, up to the next heading, or the drawing's end.
   * - It ends early, before anything that can't be an element's child:  a line of code, a block.
   * - And before the next section, a `##` heading's or a `<section label="...">` written at the top level:
   *   markup on lines one after another is one line, so a line may be split there.
   * - Comments in it are left out, as they draw nothing;  its closer moves to the end of the last element it takes.
   * - SIDE EFFECT:  changes `drawing` in place.
   */
  private gatherSections(drawing: Array<P.LineToken | P.BlockToken>) {
    const startsSection = (token: P.Token) => SECTIONS_MADE.has(token) || this.isTopSection(token)
    for (let index = 0; index < drawing.length; index++) {
      const section = onlyTokenOf(drawing[index])
      if (!(section instanceof P.JSXElementToken) || !SECTIONS_MADE.has(section)) continue
      const children = section.record.children as P.Token[]
      const closer = children.pop()!
      let end = index + 1
      for (; end < drawing.length; end++) {
        const item = drawing[end]
        if (isCommentLine(item)) continue
        if (!isMarkupLine(item)) break
        const elements = item.tokens.flatMap(childrenOf)
        const next = elements.findIndex(startsSection)
        children.push(...elements.slice(0, next < 0 ? undefined : next))
        if (next < 0) continue
        // the next section starts on this line:  what's before it is this one's, the rest a line of its own
        if (next > 0) drawing[end] = lineOfElements(item, elements.slice(next))
        break
      }
      // comments at its end are left after it
      while (end > index + 1 && isCommentLine(drawing[end - 1])) end--
      const last = children.at(-1)
      if (last) closer.record.start = last.end
      children.push(closer)
      drawing.splice(index + 1, end - index - 1)
    }
  }

  /**
   * `drawing` with each `<section label="...">` written at its top level given the docs pages' look,
   * as a `##` heading's section has (`sectionFor()`):
   * each of `sticky="stack" collapsible dividing level="2"` it doesn't say.
   * - Only a labelled section, and only at the top:  a section inside an example, or with no title, is as written.
   * - Each a copy of the file's element, its added attributes standing at its start (`isSynthetic()`).
   * - SIDE EFFECT:  changes `drawing` in place.
   */
  private withSectionLook(drawing: Array<P.LineToken | P.BlockToken>) {
    const withLook = (token: P.Token): P.Token => {
      if (token instanceof P.JSXFragmentToken && token.isImplicit)
        return new P.JSXFragmentToken({ ...token.record, children: token.children?.map(withLook) })
      if (!this.isTopSection(token)) return token
      const added = this.sectionLook(token.start, new Set(token.attributes?.map((attribute) => attribute.name)))
      if (!added.length) return token
      return new P.JSXElementToken({ ...token.record, attributes: [...(token.attributes ?? []), ...added] })
    }
    for (const [index, item] of drawing.entries()) {
      if (isMarkupLine(item)) drawing[index] = new P.LineToken({ ...item.record, tokens: item.tokens.map(withLook) })
    }
  }

  /** Is `token` a `<section label="...">` written in the file, in the language's word for it? */
  private isTopSection(token: P.Token | undefined): token is P.JSXElementToken {
    const { tag, label } = this.words.pageSection
    return (
      token instanceof P.JSXElementToken &&
      !SECTIONS_MADE.has(token) &&
      withoutAccents(token.tagName) === tag &&
      !!token.attributes?.some((attribute) => attribute.name === label)
    )
  }

  /** An attribute the twin adds, `name="value"` or bare `name`, standing at `start` with no text of its own. */
  private static attributeAt(start: number, name: string, quoted?: string): P.JSXAttributeToken {
    const value = quoted === undefined ? undefined : new P.TextToken({ value: quoted, raw: quoted, start })
    return new P.JSXAttributeToken({ name, start, value, raw: "", synthetic: true } as P.JSXAttributeTokenProps)
  }

  ////////////////
  // ## Lines
  ////////////////

  /**
   * The twin:  `tokens`, then the tag's body on its own line;  and its block.
   * - `before`:  lines at the top of its block, e.g. a loop's riders.
   */
  private lineAndBlock(tokens: P.Token[], before: P.Token[][] = [], block = this.block): PageTwinLine {
    const { line } = this
    const inlineBody = this.inlineBody
    // nothing to open:  no `:` ending its words, e.g. `<empty/>` is `if there are none`
    const last = tokens.at(-1)
    const bodiless = !block?.tokens.length && !before.length && !inlineBody.length
    if (bodiless && last && PageTwin.isSynthetic(last) && last.value === ":") tokens.pop()
    // a body on its line under lines at the top of its block:  its own line after them, as code spell can't have
    // both a body on its line and a block under it
    const inlineBelow = before.length && inlineBody.length ? inlineBody : []
    spaceAfter(tokens)
    const twinLine = new P.LineToken({ ...line.record, tokens: [...tokens, ...(inlineBelow.length ? [] : inlineBody)] })
    const takesNextItem = !!block
    if (!before.length) return { line: twinLine, body: block, takesNextItem }
    const indent = block?.indent ?? (line.indent ?? 0) + 1
    const lineOf = (lineTokens: P.Token[]) =>
      new P.LineToken({ start: this.head.start, line: this.head.line, ch: this.head.ch, indent, tokens: lineTokens })
    const below = inlineBelow.length
      ? [
          new P.LineToken({
            start: inlineBelow[0]!.start,
            line: this.head.line,
            ch: this.head.ch,
            indent,
            tokens: inlineBelow
          })
        ]
      : []
    const body = new P.BlockToken({
      start: block?.start ?? this.head.start,
      line: block?.line ?? this.head.line,
      ch: block?.ch ?? this.head.ch,
      indent,
      tokens: [...before.map(lineOf), ...below, ...(block?.tokens ?? [])]
    })
    return { line: twinLine, body, takesNextItem }
  }

  /**
   * What follows the head on its own line, before any closer ending it:  `✓` in `<if it is done>✓</>`.
   * - A comment after the closer stays, after the body.
   */
  private get inlineBody(): P.Token[] {
    const rest = this.line.tokens.slice(1)
    let closer = rest.length - 1
    while (closer >= 0 && !(rest[closer] instanceof SP.PageCloserToken)) closer--
    if (closer < 0) return rest
    const after = rest.slice(closer + 1)
    return after.every((token) => token instanceof P.CommentToken || token instanceof P.WhitespaceToken)
      ? [...rest.slice(0, closer), ...after]
      : rest
  }

  ////////////////
  // ## Words
  ////////////////

  /**
   * The tokens of twin `shape`:  its words the language's own (synthetic), its slots the tag's.
   * - SEE:  `SP.PageTwinWords`.
   * - A slot with nothing for it gives nothing:  the line then fails to parse, saying so.
   */
  private expand(shape: string): P.Token[] {
    const tokens: P.Token[] = []
    for (const part of shape.match(/\{[^}]*\}|\S+/g) ?? []) {
      const slot = part.match(/^\{([^}]+)\}$/)
      if (!slot) {
        tokens.push(...this.synthetic(part))
        continue
      }
      const text = slot[1] === "words" ? this.tag.name : this.tag.phrase
      if (slot[1] === "words" && text && SP.plainPartName(text.text) !== text.text.trim())
        tokens.push(...this.synthetic(SP.plainPartName(text.text)))
      else tokens.push(...(text?.tokens ?? []))
      spaceAfter(tokens)
    }
    return tokens
  }

  /**
   * A `<for>`'s attributes, as lines of code spell at the top of its body:  a rider each, as `while waiting:` is.
   * - `loading={no}`:  a rider with nothing in it.
   * - `loading="Loading Jobs..."`:  `while waiting say "Loading Jobs..."`, drawn as the look around it says;
   *   `loading="skeleton"` (`"spinner"`, `"none"`) names a look for this list alone (`core.drawLooking()`).
   * - `hide-empty` goes on the section, so nothing but a title needs it;  with it, no "nothing found" either.
   * - Whatever isn't its own goes on what's around its items:  `<for films as="cards" columns="4" />`.
   * - A table's:  its head first, `tableHead`, then the row each item's cells are drawn in (`core.drawRead()`).
   */
  private forLines(tableHead?: P.JSXElementToken): P.Token[][] {
    const { tag } = this
    if (tag.kind !== "for each" || !tag.attributes.length) return []
    const words = this.words.forTag
    const own = (name: string) => tag.attributes.find((attribute) => attribute.name === name)
    const isNo = (attribute: SP.PageAttribute) => !attribute.value?.quoted && attribute.value?.text.trim() === words.no
    const said = (attribute: SP.PageAttribute) =>
      attribute.value?.quoted ? `"${attribute.value.text}"` : attribute.value!.text.trim()
    const lines: string[] = []
    const loading = own("loading")
    if (loading && isNo(loading)) lines.push(words.waiting)
    else if (loading?.value) lines.push(`${words.waitingSay} ${said(loading)}`)
    const empty = own("empty")
    const hideEmpty = own("hide-empty")
    if (empty && !hideEmpty && !isNo(empty)) {
      const text = empty.value ? said(empty) : `"${words.nothingFound}"`
      lines.push(`${words.none} <ui-text>{${text}}</ui-text>`)
    }
    const failed = own("failed")
    if (failed && isNo(failed)) lines.push(words.failed)
    else if (failed?.value) lines.push(`${words.failedSay} ${said(failed)}`)
    const title = own("title")
    if (title?.value) {
      const hidden = hideEmpty ? ' hide-empty=""' : ""
      lines.push(`${words.whole} <ui-section label={${said(title)}}${hidden}></ui-section>`)
    }
    const paging = own("paging")?.value?.text
    if (paging === words.pages) lines.push(words.inPages)
    else if (paging === words.none_) lines.push(words.allAtOnce)
    const pageSize = own("page-size")?.value?.text.trim()
    if (pageSize) lines.push(words.atATime.replaceAll("{size}", pageSize))
    const layout = own("as")?.value?.text
    if (layout) {
      const handedOn = tag.attributes.filter((attribute) => !FOR_OWN_ATTRIBUTES.has(attribute.name))
      const head = [layout, ...handedOn.map((attribute) => attribute.raw)].join(" ")
      const row = layout === words.table ? `<${words.row}></${words.row}>` : ""
      lines.push(`${words.items} <${head}>${row}</${layout}>`)
    }
    const twins = lines.map((line) => this.synthetic(line))
    if (tableHead) PageTwin.withHead(twins.at(-1)!, tableHead)
    return twins
  }

  ////////////////
  // ## A list's table
  ////////////////

  /**
   * A list's table's head, as its body's `<cell>`s are written:  drawn with the table, so it
   * shows at once, before any row has come.
   * - `head`:  `<row data-header-row>`, a heading cell for each cell, in order (`headingOf()`).
   * - `body`:  the `<for>`'s body, as each item's row draws it:  each cell without what it puts in its column's head
   *   (`slot="head"`).
   * - The cells may be inside a `<row>`:  its attributes, worked out for each item, are that item's row's (`link`,
   *   `onClick`, `color` ...);  a `<row>` beside a bare cell or other tag is an error, on the `<for>`'s line.
   * - Several `<row>`s, an `<if>` around any after the first:  each item draws them all, under the same columns
   *   (`itemRowsOf()`).  Only the first row's cells make the head.
   *   - The item is a row of rows, one body row to the table:  the first row's attributes on it, so a click anywhere
   *     on the item follows its link, and its first row bare inside it, `<row link={...} data-item-rows></row>
   *     <row>...</row>`;  the core puts the later rows in it as they're drawn (`core.drawRead()`).
   *   - Each later row says its place among those written (`data-row`):  a row above it may not be drawn.
   *   - What's wrong with where its cells go is said on the line it's about (`checkItemRows()`).
   * - `undefined`:  not a `<for ... as="table">`, or a body with no cells.
   */
  private tableHead(): { head: P.JSXElementToken; body: P.BlockToken | undefined } | undefined {
    const { tag, block } = this
    const words = this.words.forTag
    if (tag.kind !== "for each" || !block) return undefined
    const layout = tag.attributes.find((attribute) => attribute.name === "as")?.value?.text
    if (layout !== words.table) return undefined
    const headings: P.JSXElementToken[] = []
    const item = this.itemRowsOf(block.tokens)
    if (item.beside) this.noteOnce(this.rowAloneError())
    const [first] = item.rows
    const several = item.rows.length > 1
    // a cell of the first row, or a bare cell:  its heading made, the cell as each item's row draws it
    const cellOf = (token: P.Token): P.Token => {
      if (!(token instanceof P.JSXElementToken)) return token
      // an inner `<for>` in the row, making cells:  its heads made by a loop of their own, as on a line of its own
      const loop = this.innerLoopIn(token)
      if (loop) {
        headings.push(loop.head)
        return token
      }
      if (!this.isTagWord(token, words.cell)) return token
      // a name in braces is worked out for each column a loop makes:  here there's no loop to work it out for
      if (PageTwin.bracedNameOf(token)) this.noteAt(token, this.bracedNameError())
      const { heading, cell } = this.headingOf(token)
      headings.push(heading)
      return cell
    }
    // a `<row>`:  the first's cells make the head;  of several, the first is the item's, a later one says its place
    const rowOf = (row: P.JSXElementToken): P.Token[] => {
      if (row !== first) {
        const place = item.places.get(row)
        if (place === undefined || place < 2) return [row]
        const attributes = [...(row.attributes ?? []), PageTwin.attributeAt(row.start, WRITTEN_ROW, `"${place}"`)]
        return [new P.JSXElementToken({ ...row.record, attributes })]
      }
      const children = row.children?.map(cellOf) as P.JSXElementToken[] | undefined
      if (!several) return [new P.JSXElementToken({ ...row.record, children })]
      const closer = new P.JSXEndTagToken({ raw: `</${row.tagName}>`, tagName: row.tagName, start: row.start })
      const attributes = [...(row.attributes ?? []), PageTwin.attributeAt(row.start, ITEM_ROWS)]
      const box = new P.JSXElementToken({ ...row.record, attributes, children: [closer] as P.JSXElementToken[] })
      return [box, new P.JSXElementToken({ ...row.record, attributes: [], children })]
    }
    const tokensOf = (token: P.Token): P.Token[] =>
      token instanceof P.JSXElementToken && this.isTagWord(token, words.row) ? rowOf(token) : [cellOf(token)]
    const lineOf = (line: P.LineToken) => {
      const tokens = line.tokens.map((token) => {
        const children = token instanceof P.JSXFragmentToken && token.isImplicit ? token.children : undefined
        const made = children ? children.flatMap(tokensOf) : tokensOf(token)
        if (children) return new P.JSXFragmentToken({ ...token.record, children: made })
        // the item's row and its first row, where the first was written alone
        return made.length > 1
          ? new P.JSXFragmentToken({ start: token.start, raw: "", children: made, isImplicit: true })
          : made[0]!
      })
      return new P.LineToken({ ...line.record, tokens })
    }
    const lines = block.tokens.map((each, at) => {
      // an inner `<for>` making cells, its columns known only as the page runs:  its heads made by a loop of its own
      const loop = this.innerLoopAt(block.tokens, at)
      if (loop) {
        headings.push(loop.head)
        return each
      }
      if (each instanceof P.BlockToken && this.innerLoopAt(block.tokens, at - 1)) return this.innerBody(each)
      // a later row's `<if>`:  its rows say their place
      if (each instanceof P.BlockToken && first && PageTwin.isIfLine(block.tokens[at - 1]))
        return new P.BlockToken({
          ...each.record,
          tokens: each.tokens.map((line) => (line instanceof P.LineToken ? lineOf(line) : line))
        })
      return each instanceof P.LineToken ? lineOf(each) : each
    })
    if (first && !item.beside) this.checkItemRows(item.rows, item.places)
    if (!headings.length) return undefined
    const at = this.head.start
    const row = this.elementAt(at, words.row, [PageTwin.attributeAt(at, HEADER_ROW)], headings)
    return { head: row, body: new P.BlockToken({ ...block.record, tokens: lines }) }
  }

  /**
   * The `<row>`s of a list table's body, `items`, as written:  each at the top, or in an `<if>` (or its `<otherwise>`)
   * after the first.
   * - `places`:  each row's place among the item's rows as written, the first 1.  The branches of one `<if>`
   *   (`<otherwise if>`, `<otherwise>`) share theirs, as only one is drawn:  the rows after them follow the longest.
   * - `beside`:  a `<row>` beside a bare cell or another tag, at the top or in an `<if>`;  or an `<if>` before the
   *   first row, which makes the head.
   * - Other tags (`<empty>`, an inner `<for>` making cells) aren't rows, and are left as they are.
   */
  private itemRowsOf(items: readonly P.Token[]): {
    rows: P.JSXElementToken[]
    places: Map<P.JSXElementToken, number>
    beside: boolean
  } {
    const { row } = this.words.forTag
    const rows: P.JSXElementToken[] = []
    const places = new Map<P.JSXElementToken, number>()
    let others = 0
    let ifFirst = false
    // the next row's place;  in an `<if>`'s branches, where they start and the most rows one has
    let next = 1
    let branches: { from: number; most: number } | undefined
    const endBranches = () => {
      if (branches) next = branches.from + branches.most
      branches = undefined
    }
    const read = (line: P.Token, from: number): number => {
      if (!(line instanceof P.LineToken)) return from
      let place = from
      for (const token of line.tokens.flatMap(childrenOf)) {
        if (!(token instanceof P.JSXElementToken)) continue
        if (!this.isTagWord(token, row)) {
          others++
          continue
        }
        rows.push(token)
        places.set(token, place++)
      }
      return place
    }
    items.forEach((each, at) => {
      const kind = PageTwin.ifKindOf(each)
      if (kind === "if") endBranches()
      if (kind) return
      if (each instanceof P.BlockToken && PageTwin.ifKindOf(items[at - 1])) {
        if (!rows.length) ifFirst = true
        branches ??= { from: next, most: 0 }
        let place = branches.from
        for (const line of each.tokens) place = read(line, place)
        branches.most = Math.max(branches.most, place - branches.from)
        return
      }
      endBranches()
      next = read(each, next)
    })
    endBranches()
    return { rows, places, beside: rows.length > 0 && (others > 0 || ifFirst) }
  }

  /** Is `item` the line of an `<if>`, `<otherwise if>` or `<otherwise>`, whose block is the item after it? */
  private static isIfLine(item: P.Token | undefined): boolean {
    return PageTwin.ifKindOf(item) !== undefined
  }

  /** The kind of `<if>` tag `item` is the line of:  `"if"`, `"otherwise if"`, `"otherwise"`;  else `undefined`. */
  private static ifKindOf(item: P.Token | undefined): string | undefined {
    const tag = item instanceof P.LineToken ? item.tokens[0] : undefined
    return tag instanceof SP.PageTagToken && IF_KINDS.has(tag.tag.kind) ? tag.tag.kind : undefined
  }

  /**
   * Where the cells of an item's `rows` go, as written (`tableItemPlaces()`):  what's wrong said on the line it's
   * about, a cell's or a row's.
   * - A first row with a cell an inner `<for>` makes has columns known only as the page runs:  only how many rows a
   *   cell covers is checked;  the page cuts a row too wide as it draws it.
   */
  private checkItemRows(rows: readonly P.JSXElementToken[], places: ReadonlyMap<P.JSXElementToken, number>) {
    const { row, cell } = this.words.forTag
    const cellsOf = (each: P.JSXElementToken) =>
      ((each.children ?? []) as P.Token[]).filter(
        (child): child is P.JSXElementToken => child instanceof P.JSXElementToken && this.isTagWord(child, cell)
      )
    const cells = rows.map(cellsOf)
    const open = !!rows[0]?.children?.some((child) => child instanceof P.JSXElementToken && this.innerLoopIn(child))
    const written = cells.map((each, at) => ({
      written: places.get(rows[at]!),
      cells: each.map((token) => ({
        name: token.attributes?.find((attribute) => attribute.name === COLUMN_NAME)
          ? this.columnNameOf(token)
          : undefined,
        columns: this.countOf(token, COLUMNS),
        rows: this.countOf(token, ROWS)
      }))
    }))
    const tags = { row: `<${row}>`, cell: `<${cell}>` }
    for (const problem of tableItemPlaces(written, { open }).problems) {
      if (problem.kind === "too-wide") {
        const said = { ...tags, N: problem.columns, M: problem.of }
        this.noteAt(rows[problem.row]!, this.language.parserMessage("page-for-table-row-too-wide", said))
        continue
      }
      const at = cells[problem.row]![problem.cell]!
      if (problem.kind === "too-tall") {
        const said = { ...tags, N: problem.rows, M: problem.left }
        this.noteAt(at, this.language.parserMessage("page-for-table-cell-too-tall", said))
      } else if (open) continue
      else if (problem.kind === "no-column") {
        const names = problem.names.map((name) => `"${name}"`).join(", ")
        const said = { ...tags, name: problem.name, names }
        this.noteAt(at, this.language.parserMessage("page-for-table-no-column", said))
      } else {
        const said = { ...tags, name: problem.name, N: problem.rows }
        this.noteAt(at, this.language.parserMessage("page-for-table-column-covered", said))
      }
    }
  }

  /** The column `cell` names, `<cell "Owner">`. */
  private columnNameOf(cell: P.JSXElementToken): string {
    const named = cell.attributes?.find((attribute) => attribute.name === COLUMN_NAME)
    return named ? attributeText(named) : ""
  }

  /**
   * How many columns or rows `cell` covers, its `english` attribute (`columns`, `rows`) as the file's language writes
   * it:  a whole number, at least 1;  1 when it's worked out as the page runs.
   */
  private countOf(cell: P.JSXElementToken, english: string): number {
    const { lang } = this.language
    const name = SP.ComponentPacks.attributeNameFor(CELL_TAG, english, lang)
    const attribute = cell.attributes?.find((each) => each.name === english || each.name === name)
    if (!attribute || attribute.value instanceof P.JSXExpressionToken) return 1
    const count = Math.floor(Number(attributeText(attribute)))
    return Number.isFinite(count) && count > 1 ? count : 1
  }

  /**
   * `cell`'s heading in its table's head, and the cell as each row draws it.
   * - The heading:  what the cell puts in its column's head (`slot="head"`, the language's word for Spell UI's
   *   `<ui-cell>`'s `head` slot), else its name;  with the cell's attributes a head takes (`HEADING_TAKES`), written
   *   as plain words, so it's aligned, sized and sorts as its column does;  `data-key`, its column's name, what a
   *   header click sorts by.
   * - What it puts in the head belongs to the list, not a row:  drawn once, in the head, never in a row;  the
   *   attribute that put it there is left out, so it's the heading cell's own content.
   * - A head holding a control never sorts:  a click on it is the control's (`data-sortable="false"`, no `sort`).
   * - An attribute worked out for each item (`align={...}`) stays the cell's:  no item to work it out for in the head.
   */
  private headingOf(cell: P.JSXElementToken): { heading: P.JSXElementToken; cell: P.JSXElementToken } {
    const slot = this.words.forTag.headSlot
    const inHead = (child: P.Token) =>
      child instanceof P.JSXElementToken &&
      !!child.attributes?.some((attribute) => attribute.name === SLOT && attributeText(attribute) === slot)
    const children = (cell.children ?? []) as P.Token[]
    const heads = children.filter(inHead) as P.JSXElementToken[]
    const named = cell.attributes?.find((attribute) => attribute.name === COLUMN_NAME)
    const name = named ? attributeText(named) : ""
    const at = cell.start
    const said = (cell.attributes ?? []).filter(
      (attribute) =>
        this.isHeadingAttribute(attribute, heads.length > 0) && !(attribute.value instanceof P.JSXExpressionToken)
    )
    const key = `"${name.replace(/[[\]]/g, "$&$&").replace(/"/g, "”")}"`
    const attributes = [...said, PageTwin.attributeAt(at, COLUMN_KEY, key)]
    if (heads.length) attributes.push(PageTwin.attributeAt(at, SORTABLE, '"false"'))
    const unslotted = (head: P.JSXElementToken) =>
      new P.JSXElementToken({ ...head.record, attributes: head.attributes?.filter((each) => each.name !== SLOT) })
    const contents = heads.length
      ? heads.map(unslotted)
      : name
        ? [new P.JSXTextToken({ value: name, raw: name, start: named!.start })]
        : []
    const heading = this.elementAt(at, cell.tagName, attributes, contents)
    if (!heads.length) return { heading, cell }
    const rest = children.filter((child) => !inHead(child)) as P.JSXElementToken[]
    return { heading, cell: new P.JSXElementToken({ ...cell.record, children: rest }) }
  }

  /**
   * Is `attribute`, on a list table's cell, one its heading takes:  one of `HEADING_TAKES`, in English or as the
   * file's language writes it on a cell (`ComponentPacks.attributeNameFor()`)?
   * - A head holding a control (`holdsControl`) never takes `sort`.
   */
  private isHeadingAttribute(attribute: P.JSXAttributeToken, holdsControl: boolean): boolean {
    const english = this.englishNameOf(attribute)
    return !!english && !(holdsControl && english === SORT)
  }

  /**
   * The inner `<for>` whose tag line is `items[at]`, making cells in a list table's body, its body the item after it:
   * its heads, as a loop of their own in the table's head (`<for field in the fields><cell ...>Name</cell></for>`).
   * - Its loop runs where the head is drawn, over the same list:  so a list the page holds, never the row's item.
   * - Each head as `headingOf()` makes it, written out:  `SpellJSX` reads a `<for>` in markup again from its text.
   *   Its attributes worked out for each of its items stay (`sort={its name}`):  the loop's item is there.
   */
  private innerLoopAt(items: readonly P.Token[], at: number): { head: P.JSXElementToken } | undefined {
    const line = items[at]
    const body = items[at + 1]
    const tag = line instanceof P.LineToken ? line.tokens[0] : undefined
    if (!(tag instanceof SP.PageTagToken) || tag.tag.kind !== "for each" || !(body instanceof P.BlockToken))
      return undefined
    const cells = body.tokens.flatMap((item) =>
      item instanceof P.LineToken
        ? item.tokens.flatMap((token) =>
            token instanceof P.JSXFragmentToken && token.isImplicit ? (token.children ?? []) : [token]
          )
        : []
    )
    return this.loopHead(tag.tag.word, tag.tag.phrase?.text ?? "", cells, tag)
  }

  /**
   * An inner `<for>` written in markup, inside a list table's `<row>`, making cells:  its heads, as `innerLoopAt()`
   * makes them for one on a line of its own (epic `data-explorer` I7).
   * - The row draws it as written:  `SpellJSX` reads it again from its text.
   * - `undefined`:  not a `<for>`, or one making no cells.
   */
  private innerLoopIn(token: P.JSXElementToken): { head: P.JSXElementToken } | undefined {
    const word = this.tag.word
    if (token.tagName !== word) return undefined
    const opened = new RegExp(`^<${word}\\s+([^>]*)>`).exec(token.raw ?? "")
    if (!opened) return undefined
    return this.loopHead(word, opened[1]!.trim(), (token.children ?? []) as P.Token[], token)
  }

  /**
   * The head's loop for an inner `<for>` (`word`, its `phrase`) making `cells`:  `undefined` when none is a cell.
   * - Each head as `headingOf()` makes it, written out:  `SpellJSX` reads a `<for>` in markup again from its text.
   *   Its attributes worked out for each of its items stay (`sort={its name}`):  the loop's item is there.
   */
  private loopHead(
    word: string,
    phrase: string,
    cells: readonly P.Token[],
    at: { start: number; line?: number; ch?: number }
  ): { head: P.JSXElementToken } | undefined {
    const heads = cells.filter(
      (token): token is P.JSXElementToken =>
        token instanceof P.JSXElementToken && this.isTagWord(token, this.words.forTag.cell)
    )
    if (!heads.length) return undefined
    const ch = at.ch ?? 0
    const text = [
      `<${word} ${phrase}>`,
      ...heads.map((cell) => "\t".repeat(ch + 1) + this.headingText(cell)),
      `${"\t".repeat(ch)}</${word}>`
    ].join("\n")
    const head = new P.JSXElementToken({
      tagName: word,
      start: at.start,
      line: at.line,
      ch,
      raw: text,
      children: [
        new P.JSXEndTagToken({ raw: `</${word}>`, tagName: word, start: at.start })
      ] as unknown as P.JSXElementToken[],
      synthetic: true
    } as P.JSXElementTokenProps)
    return { head }
  }

  /** An inner `<for>`'s body, as each row draws it:  each cell without what it puts in its column's head. */
  private innerBody(body: P.BlockToken): P.BlockToken {
    const tokens = body.tokens.map((item) => {
      if (!(item instanceof P.LineToken)) return item
      const cell = (token: P.Token) =>
        token instanceof P.JSXElementToken && this.isTagWord(token, this.words.forTag.cell)
          ? this.headingOf(token).cell
          : token
      const inLine = item.tokens.map((token) =>
        token instanceof P.JSXFragmentToken && token.isImplicit
          ? new P.JSXFragmentToken({ ...token.record, children: token.children?.map(cell) })
          : cell(token)
      )
      return new P.LineToken({ ...item.record, tokens: inLine })
    })
    return new P.BlockToken({ ...body.record, tokens })
  }

  /**
   * `cell`'s heading in an inner loop, as text (`innerLoopAt()`):  what `headingOf()` makes, its attributes as
   * written, those worked out for the loop's item too.
   */
  private headingText(cell: P.JSXElementToken): string {
    const slot = this.words.forTag.headSlot
    const inHead = (child: P.Token): child is P.JSXElementToken =>
      child instanceof P.JSXElementToken &&
      !!child.attributes?.some((attribute) => attribute.name === SLOT && attributeText(attribute) === slot)
    const heads = ((cell.children ?? []) as P.Token[]).filter(inHead)
    const named = cell.attributes?.find((attribute) => attribute.name === COLUMN_NAME)
    const name = named ? attributeText(named) : ""
    const said = (cell.attributes ?? [])
      .filter((attribute) => this.isHeadingAttribute(attribute, heads.length > 0))
      .map((attribute) => `${attribute.raw ?? ""}`.trim())
    const key = name.replace(/[[\]]/g, "$&$&").replace(/"/g, "”")
    // named in braces, `<cell {its title}>`:  worked out for the loop's item, as its heading and its key
    const braced = PageTwin.bracedNameOf(cell)
    said.push(braced ? `${COLUMN_KEY}=${braced}` : `${COLUMN_KEY}="${key}"`)
    if (heads.length) said.push(`${SORTABLE}="false"`)
    const contents = heads.length
      ? heads.map((head) => `${head.raw ?? ""}`.replace(/\s+slot="[^"]*"/, "")).join("")
      : (braced ?? (name ? name.replace(/[{}<>]/g, "") : this.namedBy(cell)))
    return `<${cell.tagName} ${said.join(" ")}>${contents}</${cell.tagName}>`
  }

  /**
   * What an inner loop's cell with no name is headed by:  the property it sorts or searches by, worked out for the
   * loop's item, `sort={its name}` => `{its name}` (epic `data-explorer` P3);  nothing when it says neither.
   */
  private namedBy(cell: P.JSXElementToken): string {
    for (const english of [SORT, SEARCH]) {
      const attribute = cell.attributes?.find((each) => this.englishNameOf(each) === english)
      const value = attribute?.value
      if (value instanceof P.JSXExpressionToken && typeof value.contents === "string") return `{${value.contents}}`
      if (value instanceof P.TextToken) return value.innerText.replace(/[{}<>]/g, "")
    }
    return ""
  }

  /** `attribute`'s English name, as a cell's:  `sort` for Spanish's, which is `sort` too. */
  private englishNameOf(attribute: P.JSXAttributeToken): string | undefined {
    const { lang } = this.language
    return HEADING_TAKES.find(
      (name) => name === attribute.name || SP.ComponentPacks.attributeNameFor(CELL_TAG, name, lang) === attribute.name
    )
  }

  /**
   * The name `cell` gives its column in braces, `{its title}` for `<cell {its title}>`, as written:
   * `undefined` for a quoted name, or none.
   */
  private static bracedNameOf(cell: P.JSXElementToken): string | undefined {
    const value = cell.attributes?.find((attribute) => attribute.name === COLUMN_NAME)?.value
    return value instanceof P.JSXExpressionToken && typeof value.contents === "string"
      ? `{${value.contents}}`
      : undefined
  }

  /** What's wrong with a cell named in braces that no loop makes:  its name goes in quotes. */
  private bracedNameError(): string {
    return this.language.parserMessage("cell-name-in-braces-outside-loop", { cell: this.words.forTag.cell })
  }

  /** What's wrong with a list table's body holding a `<row>` beside other tags:  the row holds its cells alone. */
  private rowAloneError(): string {
    const { row, cell } = this.words.forTag
    return this.language.parserMessage("page-for-table-row-alone", { row: `<${row}>`, cell: `<${cell}>` })
  }

  /**
   * Note `message` on the tag's head, for `errorsIn()` to report on its line, unless it's noted there already:  a
   * twin is made again for the same tokens (colouring a line, parsing it again).
   * - The one thing it writes on the file's tokens:  what's wrong in the tag's body, seen only as the twin reads it.
   */
  private noteOnce(message: string) {
    if (!SP.pageErrorOf(this.head)?.includes(message)) SP.addPageError(this.head, message)
  }

  /**
   * Note `message` on `token`, in the tag's body (a cell, a row), for `errorsIn()` to report on ITS line, unless it's
   * noted there already:  as `noteOnce()`, the head keeping the token (`SP.addPageErrorWithin()`).
   */
  private noteAt(token: P.Token, message: string) {
    if (!SP.pageErrorOf(token)?.includes(message)) SP.addPageErrorWithin(this.head, token, message)
  }

  /** An element the twin makes, `<tag ...attributes>...children</tag>`, standing at `start` (`isSynthetic()`). */
  private elementAt(
    start: number,
    tag: string,
    attributes: P.JSXAttributeToken[],
    children: P.Token[]
  ): P.JSXElementToken {
    const closer = new P.JSXEndTagToken({ raw: `</${tag}>`, tagName: tag, start })
    return new P.JSXElementToken({
      tagName: tag,
      start,
      line: this.head.line,
      ch: this.head.ch,
      raw: "",
      attributes,
      children: [...children, closer] as P.JSXElementToken[],
      synthetic: true
    } as P.JSXElementTokenProps)
  }

  /** Is `element` the language's tag `word`, as written:  `cell`, `ui-cell`, `es-celda`? */
  private isTagWord(element: P.JSXElementToken, word: string): boolean {
    const name = withoutAccents(element.tagName.toLowerCase())
    return name === word || name === `ui-${word}` || name === `${this.language.lang}-${word}`
  }

  /**
   * `line`, the rider naming a list's table, `show them in : <table><row></row></table>`, with `head` first in its
   * table.
   * - SIDE EFFECT:  the table's children, made here (`synthetic()`).
   */
  private static withHead(line: P.Token[], head: P.JSXElementToken) {
    const table = line.find((token) => token instanceof P.JSXElementToken)
    ;(table?.record.children as P.Token[] | undefined)?.unshift(head)
  }

  /** `words`, the language's own, as synthetic tokens standing at the tag. */
  private synthetic(words: string): P.Token[] {
    const tokens = this.spell.tokenize(words)
    P.Tokenizer.shiftTokens(tokens, 0)
    for (const token of tokens) {
      Object.assign(token.record, {
        start: this.head.start,
        line: this.head.line,
        ch: this.head.ch,
        whitespace: " ",
        synthetic: true
      })
    }
    return tokens
  }

  /** An outline's bullet, `- `, for a line the page's flag adds to its body. */
  private bullet(): P.Token {
    return this.synthetic("-")[0]!
  }
}

/** What `PageTwin.of()` makes of a page's head, or a tag in its body. */
export type PageTwinLine = {
  /** The line, as code spell's twin of it. */
  line: P.LineToken
  /** Its body, as its twin's:  the tag's indented lines, and any its attributes add. */
  body?: P.BlockToken
  /** Does the line take its own indented block, the item after it? */
  takesNextItem: boolean
  /** It takes that block, though nothing of it is left for its body:  a page with nothing in it. */
  swallowsNextItem?: boolean
  /** A tag with no twin:  its line is skipped, and its block. */
  skipped?: boolean
  /**
   * How many of its body's first lines are a `<for>`'s riders (`show them in: <grid></grid>`, `while waiting:`):
   * code spell writes them under the loop, after its body.
   */
  riders?: number
}

/**
 * A space after the last of `tokens`, if it has none:  the end of a slot's run, which a twin puts beside a word it was
 * never next to, e.g. a phrase and the word after it.
 * - Never within a run:  `2 ... 10` and `jack, queen` keep their spacing, which their rules read.
 * - SIDE EFFECT:  sets its `whitespace`;  only twins read a tag's own tokens.
 */
function spaceAfter(tokens: P.Token[]) {
  const last = tokens.at(-1)
  if (last && !last.whitespace) last.record.whitespace = " "
}

/** The tag of a run of a page's prose, drawn as markdown:  `markdown_block`'s. */
const MARKDOWN = "markdown"

/** A `##` heading, starting a page's section:  its text. */
const HEADING = /^##\s+(.*)$/

/** The sections the twin made for `##` headings (`sectionFor()`), apart from those written as tags. */
const SECTIONS_MADE = new WeakSet<P.Token>()

/** Is `item` a line holding only markup:  elements, fragments? */
function isMarkupLine(item: P.Token | undefined): item is P.LineToken {
  return (
    item instanceof P.LineToken &&
    item.tokens.length > 0 &&
    item.tokens.every((token) => token instanceof P.JSXElementToken || token instanceof P.JSXFragmentToken)
  )
}

/** Is `item` a line holding only a comment (`<!-- ... -->`, `//`):  it draws nothing. */
function isCommentLine(item: P.Token | undefined): boolean {
  return item instanceof P.LineToken && item.tokens.length === 1 && item.tokens[0] instanceof P.CommentToken
}

/** The one token of `item`, a line of one token. */
function onlyTokenOf(item: P.Token | undefined): P.Token | undefined {
  return item instanceof P.LineToken && item.tokens.length === 1 ? item.tokens[0] : undefined
}

/** A line in `line`'s place holding `elements`, the end of its markup:  one element, or an implicit fragment. */
function lineOfElements(line: P.LineToken, elements: P.Token[]): P.LineToken {
  const [first] = elements
  const token =
    elements.length === 1
      ? first!
      : new P.JSXFragmentToken({ start: first!.start, raw: "", children: elements, isImplicit: true })
  return new P.LineToken({ ...line.record, start: first!.start, tokens: [token] })
}

/** `token` as children of what holds it:  an implicit fragment's children, else itself. */
function childrenOf(token: P.Token): P.Token[] {
  return token instanceof P.JSXFragmentToken && token.record.isImplicit ? (token.children ?? []) : [token]
}

/** The text an attribute says, without its quotes:  `head` in `slot="head"`. */
function attributeText(attribute: P.JSXAttributeToken): string {
  const value = attribute.value as P.Token | undefined
  if (value instanceof P.TextToken) return value.innerText
  return value ? `${value.value ?? ""}` : ""
}

/** What names a list table's cell's column, `<cell "Name">`:  the parser's quoted name for it. */
const COLUMN_NAME = "data-column"

/** The mark on an item of several rows (`<row data-item-rows>`):  the core puts its later rows in it. */
const ITEM_ROWS = "data-item-rows"

/** A later row's place among its item's rows as written (`data-row="2"`):  Spell UI's table places its cells by it. */
const WRITTEN_ROW = "data-row"

/** A cell's columns and rows, by their English names:  how many it covers. */
const COLUMNS = "columns"
const ROWS = "rows"

/** The kinds of an `<if>`'s tags, whose block a later row may be in. */
const IF_KINDS = new Set(["if", "otherwise if", "otherwise"])

/** What a header cell says it sorts by, Spell UI's:  its column's name. */
const COLUMN_KEY = "data-key"

/** The mark on a list table's head, its header row:  the core finds it by this. */
const HEADER_ROW = "data-header-row"

/** Spell UI's opt-out of a sortable table's header sorting. */
const SORTABLE = "data-sortable"

/** A cell's sort. */
const SORT = "sort"

/** A cell's search:  the property the box under its heading looks in (epic `data-explorer` P3). */
const SEARCH = "search"

/** The web's word for where an element goes in what holds it:  `slot="head"`. */
const SLOT = "slot"

/**
 * The attributes of a list table's cell its heading takes, by their English names:  so the head is aligned, sized,
 * covers columns and sorts as its column does;  never `rows`, the item's own.  ONE list:  a new one is a word here.
 */
const HEADING_TAKES = ["align", "vertical-align", SORT, SEARCH, COLUMNS, "width", "min-width", "max-width"]

/** Spell UI's table cell, whose attribute names a language's cells are read by. */
const CELL_TAG = "ui-cell"

/** `<for>`'s own attributes, by their English names:  any other goes on what's around its items. */
const FOR_OWN_ATTRIBUTES = new Set(["title", "loading", "empty", "hide-empty", "failed", "paging", "page-size", "as"])
