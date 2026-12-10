import { core, Thing, List, App, Place, h } from "@spell/core"

core.heading("Open Library:  books, found by their titles")
/////////////////////////////////////////////////
// ## Open Library:  books, found by their titles
/////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in BookSearch.spell.
// It has no list of every book, only a search:  a program searches it, `every book where its title includes ...`.
// Its covers are pictures on another server, covers.openlibrary.org, each address built from the book's cover id.

export class Book extends Thing {
  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/BookSearch.api.spell", start: 616, end: 635 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "author name" is a list of text
  static { this.declareProp("authorName", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/BookSearch.api.spell", start: 637, end: 672 } }) }
  get authorName() { return this.getProp("authorName") }
  set authorName(value) { this.setProp("authorName", value) }

  // - its "first publish year" is a number
  static { this.declareProp("firstPublishYear", { type: "number", declaredAt: { path: "/BookSearch.api.spell", start: 674, end: 710 } }) }
  get firstPublishYear() { return this.getProp("firstPublishYear") }
  set firstPublishYear(value) { this.setProp("firstPublishYear", value) }

  /** a picture's address */
  // - its "cover i" is text
  //   -- a picture's address
  static { this.declareProp("coverI", { type: "text", declaredAt: { path: "/BookSearch.api.spell", start: 712, end: 758 } }) }
  get coverI() { return this.getProp("coverI") }
  set coverI(value) { this.setProp("coverI", value) }

  draw() {
    return h("ui-card", { class: "book" },
      h("ui-image", { src: () => this.coverI, alt: "", "aspect-ratio": "2:3", crop: true }),
      h("ui-content",
        h("ui-header", () => this.title),
        h("ui-meta", () => core.getItemAt(this.authorName, 0), " · ", () => this.firstPublishYear)
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/BookSearch#open_library",
    collection: "books",
    times: ["created", "modified"], select: ["title", "authorName", "firstPublishYear", "coverI"] }

  // - it lives in open library
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/BookSearch.api.spell", start: 590, end: 614 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in open library
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/BookSearch.api.spell", start: 590, end: 614 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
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

export class BookSearch extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // - its "search" is text
  static { this.declareProp("search", { type: "text" }) }
  get search() { return this.getProp("search") }
  set search(value) { this.setProp("search", value) }

  create() {
    this.search = "dune"
  }

  /** What Open Library finds for the search */
  static { this.declareProp("matches", { declaredAt: { path: "/BookSearch.spell", start: 434, end: 497 }, readsFrom: ["@spell/examples/BookSearch#open_library"] }) }
  get matches() { return core.waitedValue(this, "matches", () => core.waitedSteps(this, function* () {
    return core.filter(yield core.savedThings(Book, { search: { title: this.search } }, "looks through"), (book) => core.includes(book.title, this.search))
  }), () => [this.search]) }

  draw() {
    return h("ui-container",
      h("ui-stack", { spacing: "lg" },
        h("ui-form", { "prop:value": this },
          h("ui-stack", { direction: "horizontal", wrap: true, align: "center", justify: "between", spacing: "sm" },
            h("ui-header", { size: "large" }, "Book Search"),
            h("ui-input", {
              name: "search",
              icon: "search",
              placeholder: "A book, by its title",
              "aria-label": "Search Open Library"
            })
          )
        ),
        () => core.drawIf(() => core.isStillArriving(() => this.matches), () => [h("ui-text", { class: "arriving", size: "small", color: "grey" }, "Asking Open Library again…")]),
        () => core.drawRead(() => this.matches, (book) => core.drawThing(book), {
          waitingSay: () => "Asking Open Library",
          none: () => h("ui-text", "No book is called that."),
          failedSay: () => "Open Library can't be reached just now.",
          items: () => h("ui-cards", { columns: "5", doubling: true })
        }),
        h("ui-text", { size: "small", color: "grey", paragraph: true },
          "From ",
          h("ui-link", { link: "https://openlibrary.org/developers/api" }, "Open Library's API"),
          ", asked again for every search."
        )
      )
    )
  }
}
export const bookSearch = new BookSearch()

core.heading("A book")
////////////
// ## A book
////////////
// Its cover, its title, who wrote it and when.

// -----------
if (!core.isCarryingOver) bookSearch.start()
