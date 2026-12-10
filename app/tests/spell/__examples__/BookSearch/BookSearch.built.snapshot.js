import { core, Thing, List, App, Place, h } from "@spell/core"

export class Book extends Thing {
  static { this.declareProp("title", { type: "text" }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  static { this.declareProp("authorName", { itemType: "text", init: () => new List({ instanceType: "text" }) }) }
  get authorName() { return this.getProp("authorName") }
  set authorName(value) { this.setProp("authorName", value) }

  static { this.declareProp("firstPublishYear", { type: "number" }) }
  get firstPublishYear() { return this.getProp("firstPublishYear") }
  set firstPublishYear(value) { this.setProp("firstPublishYear", value) }

  static { this.declareProp("coverI", { type: "text" }) }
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

  static { this.declareProp("created", { type: "date" }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  static { this.declareProp("modified", { type: "date" }) }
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
export class BookSearch extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  static { this.declareProp("search", { type: "text" }) }
  get search() { return this.getProp("search") }
  set search(value) { this.setProp("search", value) }

  create() {
    this.search = "dune"
  }

  static { this.declareProp("matches", { readsFrom: ["@spell/examples/BookSearch#open_library"] }) }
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

// -----------
if (!core.isCarryingOver) bookSearch.start()
