import { core, Thing, List, App, Place, prop, thing, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("Open Library:  books, found by their titles")
/////////////////////////////////////////////////
// ## Open Library:  books, found by their titles
/////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in BookSearch.spell.
// It has no list of every book, only a search:  a program searches it, `every book where its title includes ...`.
// Its covers are pictures on another server, covers.openlibrary.org, each address built from the book's cover id.

export class Book extends Thing {
  // - its "title" is text
  @prop({ type: "text", declaredAt: { path: "/BookSearch.api.spell", start: 616, end: 635 } })
  accessor title!: string

  // - its "author name" is a list of text
  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/BookSearch.api.spell", start: 637, end: 672 } })
  accessor authorName!: List<string>

  // - its "first publish year" is a number
  @prop({ type: "number", declaredAt: { path: "/BookSearch.api.spell", start: 674, end: 710 } })
  accessor firstPublishYear!: number

  /** a picture's address */
  // - its "cover i" is text
  //   -- a picture's address
  @prop({ type: "text", declaredAt: { path: "/BookSearch.api.spell", start: 712, end: 758 } })
  accessor coverI!: string

  @drawn draw() {
    return (
      <ui-card class="book">
        <ui-image src={this.coverI} alt="" aspect-ratio="2:3" crop={true} />
        <ui-content>
          <ui-header>{this.title}</ui-header>
          <ui-meta>{core.getItemAt(this.authorName, 0)} · {this.firstPublishYear}</ui-meta>
        </ui-content>
      </ui-card>
    )
  }

  static savedIn = {
    place: "@spell/examples/BookSearch#open_library",
    collection: "books",
    times: ["created", "modified"], select: ["title", "authorName", "firstPublishYear", "coverI"] }

  // - it lives in open library
  @prop({ type: "date", declaredAt: { path: "/BookSearch.api.spell", start: 590, end: 614 } })
  accessor created!: any /* spell: type unknown */

  // - it lives in open library
  @prop({ type: "date", declaredAt: { path: "/BookSearch.api.spell", start: 590, end: 614 } })
  accessor modified!: any /* spell: type unknown */
}

export class OpenLibrary extends Place {}
export const openLibrary = core.place(new OpenLibrary(), {
  name: "@spell/examples/BookSearch#open_library",
  kind: "web server",
  at: "https://openlibrary.org",
  idColumn: "key",
  rowsIn: "docs",
  checkedEvery: 30,
  namesLike: "author_key",
  searches: { param: "q", fields: ["titles"] },
  collections: { books: {
    at: "/search.json",
    searchedOnly: true,
    pictures: { coverI: "https://covers.openlibrary.org/b/id/{id}-M.jpg" }
  } }
})

// -----------
core.heading("Book Search")
/////////////////
// ## Book Search
/////////////////
// Books by their titles, from Open Library, found as you type.
// A new search keeps the books it found last on screen, with a small mark saying it's asking again, until the new ones come:
// `if the matches are still arriving`.  A first search shows its loader instead.
// Where the books come from is in BookSearch.api.spell.

@thing
export class BookSearch extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // - its "search" is text
  @prop({ type: "text" })
  accessor search!: string

  create() {
    this.search = "dune"
  }

  /** What Open Library finds for the search */
  static { this.declareProp("matches", { declaredAt: { path: "/BookSearch.spell", start: 434, end: 497 }, readsFrom: ["@spell/examples/BookSearch#open_library"] }) }
  get matches() { return core.waitedValue(this, "matches", () => core.waitedSteps(this, function* () {
    return core.filter((yield* core.waitFor(core.savedThings(Book, { search: { title: this.search } }, "looks through"))), (book: Book) => core.includes(book.title, this.search))
  }), () => [this.search]) }

  @drawn draw() {
    return (
      <ui-container>
        <ui-stack spacing="lg">
          <ui-form prop:value={this}>
            <ui-stack direction="horizontal" wrap={true} align="center" justify="between" spacing="sm">
              <ui-header size="large">Book Search</ui-header>
              <ui-input name="search" icon="search" placeholder="A book, by its title" aria-label="Search Open Library" />
            </ui-stack>
          </ui-form>
          {core.drawIf(() => core.isStillArriving(() => this.matches), () => <>
            <ui-text class="arriving" size="small" color="grey">Asking Open Library again…</ui-text>
          </>)}
          {core.drawRead(() => this.matches, (book: Book) => core.drawThing(book), {
            waitingSay: () => "Asking Open Library",
            none: () => <ui-text>{"No book is called that."}</ui-text>,
            failedSay: () => "Open Library can't be reached just now.",
            items: () => <ui-cards columns="5" doubling={true} />
          })}
          <ui-text size="small" color="grey" paragraph={true}>
            {"From "}
            <ui-link link="https://openlibrary.org/developers/api">Open Library's API</ui-link>
            , asked again for every search.
          </ui-text>
        </ui-stack>
      </ui-container>
    )
  }
}

/**
 * `<test-project-app>`:  a book search, drawn in its own element, e.g. by `draw the book search`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its book search's properties;  its methods call its book search's.
 * - What every view's element does, e.g. drawing its book search, is `SpellElement`'s.
 */
export class BookSearchElement extends SpellElement<BookSearch> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "book search", [
    { name: "search", kind: "string", description: "Its search." }
  ])

  create() {
    return this.currentThing?.create()
  }
}
core.useElement(BookSearch, BookSearchElement)
export const bookSearch = new BookSearch()

core.heading("A book")
////////////
// ## A book
////////////
// Its cover, its title, who wrote it and when.

// -----------
if (!core.isCarryingOver) bookSearch.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `BookSearchElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
