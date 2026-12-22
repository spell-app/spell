import { describe, expect, test } from "vite-plus/test"

import { ReactElements } from "spell/parser/parser/writers/ReactElements"
import type { ReactEndpoint } from "spell/parser/parser/writers/ReactData"
import type { ComponentMap, OutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { P } from "spell/parser/parser"
import { ReactWriter, lucideComponentName, type ReactExport } from "spell/parser/parser/writers/ReactWriter"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"
import { parseSpellProject } from "spell/parser/spell/test"

/**
 * `ReactWriter`:  small Spell projects in, the React app's files out, as `SAMPLE_OUTPUT_PROFILE` lays them out.
 * - Its value helpers, run against the core's own:  `ReactValues.test.ts`.
 * - Drawing and data:  each row of the design's mapping tables (Spell constructs to React idioms) a test, below;
 *   then the pilot, JSONPlaceholder's page, whole.
 */

/** `contents`, one file, exported into the feature folder `cards`. */
function exported(
  contents: string,
  {
    path = "/Cards.spell",
    profile = SAMPLE_OUTPUT_PROFILE,
    endpoints,
    ...given
  }: { path?: string; profile?: OutputProfile; elements?: ReactElements | undefined; endpoints?: ReactEndpoint[] } = {}
): ReactExport {
  const elements = "elements" in given ? given.elements : ELEMENTS
  const { scope, files } = parseSpellProject([{ path, contents }], { projectPath: "@acme/shop" })
  return ReactWriter.exportProject({
    parts: files.map((file) => file.match?.AST),
    scope,
    profile,
    feature: "cards",
    elements,
    ...(endpoints && { endpoints })
  })
}

/** A few of Spell UI's elements, as its element list (`custom-elements.json`) has them. */
const MANIFEST = {
  schemaVersion: "2.1.0",
  modules: [
    {
      path: "src/components/ui-comment/index.ts",
      declarations: [
        {
          tagName: "ui-comment",
          attributes: [{ name: "collapsed" }],
          slots: [{ name: "" }],
          contentParts: ["ui-content", "ui-author", "ui-description"]
        }
      ]
    },
    {
      path: "src/components/ui-parts/index.ts",
      declarations: [{ tagName: "ui-content" }, { tagName: "ui-author" }, { tagName: "ui-description" }]
    },
    {
      declarations: [
        { tagName: "ui-rating", attributes: [{ name: "value" }], events: [{ name: "ui-changed" }] },
        { tagName: "ui-button", attributes: [{ name: "color" }, { name: "icon" }] },
        { tagName: "ui-loader", attributes: [{ name: "inline" }] },
        { tagName: "ui-select", attributes: [{ name: "value" }], events: [{ name: "ui-changed" }] },
        { tagName: "ui-item", attributes: [{ name: "value" }] }
      ]
    }
  ]
}

/** The sample profile, for an app that ships no Spell UI:  no wrapper asked for (its `ui.tree`). */
const NO_SPELL_UI: OutputProfile = {
  ...SAMPLE_OUTPUT_PROFILE,
  spellUi: false,
  ui: Object.fromEntries(Object.entries(SAMPLE_OUTPUT_PROFILE.ui).filter(([, map]) => "component" in map))
}

/** A page drawing one of Spell UI's elements the sample profile names no component for, and one it does. */
const RATED_PAGE = `a "review page" is a thing
	to draw it
		<stack>
			<rating value="3"/>
			<button>Send</button>
		</stack>
`

/** Those elements, the app's pinned Spell UI's. */
const ELEMENTS = ReactElements.fromManifest(MANIFEST, "app")

/** A shop's server and what it sends, for the reads and writes below. */
const SHOP = `shop is a web server at "https://shop.example.com"

a "product" is a thing
	it is loaded from "/products"
	it filters by maker-id
	its "id" is a number
	its "name" is text
	its "maker id" is a number
	its "in stock" is yes or no
	its "reviews" is a list of reviews, loaded from "/products/{id}/reviews"

a "review" is a thing
	it is loaded from "/reviews"
	its "id" is a number
	its "says" is text
`

/** The sample profile, the shop's place under the app's `/shop`. */
const SHOP_PROFILE: OutputProfile = {
  ...SAMPLE_OUTPUT_PROFILE,
  data: { ...SAMPLE_OUTPUT_PROFILE.data, places: { "@acme/shop#shop": { base: "/shop" } } }
}

/** `contents` after `SHOP`, exported with `SHOP_PROFILE`:  its page's file, `pages/Shop.tsx`, and the rest. */
function shop(contents: string, options: Parameters<typeof exported>[1] = {}) {
  const result = exported(`${SHOP}\n${contents}`, { profile: SHOP_PROFILE, ...options })
  return {
    ...result,
    page: result.files.get("features/cards/pages/Shop.tsx") ?? "",
    api: result.files.get("features/cards/api.ts") ?? ""
  }
}

/** A card, with derived values, for the tests below. */
const CARD = `a "card" is a thing
	its "name" is text
	its "score" is a number
	its "tags" is a list of text
	its "short name" is its name before " "
	its "shouted" is its name as upper case
`

/** A page that holds cards, and searches them. */
const DECK_PAGE = `a "deck page" is a thing
	its "search" is text
	its "cards" is a list of cards
	its "found" is the cards where its name includes the search
	its "first" is the first card in its cards
	its "label" is its first's name or "-"
	its "count" is the number of cards in its cards

	to clear it
		set its search to ""
`

describe("ReactWriter", () => {
  test("a page is a default-exported function:  state, derived values (useMemo over a list), handlers, then its drawing", () => {
    const { files } = exported(CARD + "\n" + DECK_PAGE)
    expect(files.get("features/cards/pages/Deck.tsx")).toBe(`import { useMemo, useState } from "react"

import type { Card } from "../types"

export default function Deck() {
  const [search, setSearch] = useState("")
  const [cards, setCards] = useState<Card[]>([])

  const found = useMemo(() => cards.filter((card: Card) => card.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())), [cards, search])
  const first = cards[0]
  const label = first?.name || "-"
  const count = cards.length

  function handleClear() {
    setSearch("")
  }

  return null
}
`)
  })

  test("a thing's type in types.ts;  its derived values plain functions of it in lib/, each helper they call beside them", () => {
    const { files } = exported(CARD)
    expect(files.get("features/cards/types.ts")).toBe(`export type Card = {
  name: string
  score: number
  tags: string[]
}
`)
    expect(files.get("features/cards/lib/card.ts")).toBe(`import type { Card } from "../types"

export function shortNameOf(card: Card) {
  return textBefore(card.name, " ")
}

export function shoutedOf(card: Card) {
  return card.name.toLocaleUpperCase()
}

function textBefore(text: string, mark: string): string {
  const at = mark ? text.toLocaleLowerCase().indexOf(mark.toLocaleLowerCase()) : -1
  return at < 0 ? text : text.slice(0, at)
}
`)
  })

  test("a page reads a thing's derived value through its lib/ function, imported", () => {
    const { files } = exported(`${CARD}
a "hand page" is a thing
	its "card" is a card
	its "title" is its card's shouted
`)
    const page = files.get("features/cards/pages/Hand.tsx")!
    expect(page).toContain(`import { shoutedOf } from "../lib/card"`)
    expect(page).toContain(`const [card, setCard] = useState<Card | undefined>()`)
    expect(page).toContain("const title = shoutedOf(card)")
  })

  test("what a place sends:  its id, the server's names for each field, a date as text;  a list it loads apart left out", () => {
    const { files } = exported(`shop is a web server at "https://shop.example.com"
	it writes names like "hair_color"

a "product" is a thing
	it is loaded from "/products"
	its "id" is a number
	its "product name" is text
	its "stock" is a number, stored as "qty"
	its "added" is a date
	its "on sale" is yes or no
	its "label" is its product name or "-"
`)
    expect(files.get("features/cards/types.ts")).toBe(`export type Product = {
  id: number
  product_name: string
  qty: number
  added: string
  on_sale: boolean
}
`)
    expect(files.get("features/cards/lib/product.ts")).toContain(`return product.product_name || "-"`)
  })

  test("positions count from 1 in Spell:  item 3 is .at(2);  items 2 to 3 a slice", () => {
    const { files, cantWrite } = exported(`a "list page" is a thing
	its "words" is a list of text
	its "third" is item 3 of its words
	its "middle" is items 2 to 3 of its words
	its "at" is a number
	its "picked" is item (its at) of its words
`)
    const page = files.get("features/cards/pages/List.tsx")!
    expect(page).toContain("const third = words.at(2)")
    // one known only when it runs:  from 1 in Spell, so less 1;  nothing left unwritten
    expect(page).toContain("words.at(at - 1)")
    expect(page).toContain("const middle = words.slice(1, 3)")
    expect(cantWrite).toEqual([])
  })

  test("a page's list, added to:  its setter, handed a new array", () => {
    const { files } = exported(`a "note page" is a thing
	its "notes" is a list of text
	its "draft" is text

	to keep the draft
		add its draft to its notes
		set its draft to ""
`)
    expect(files.get("features/cards/pages/Note.tsx")).toContain(`function handleKeepTheDraft() {
    setNotes([...notes, draft])
    setDraft("")
  }`)
  })

  test("a Spell test of a thing becomes a Vitest test beside its lib/ file", () => {
    const { files, cantWrite } = exported(`${CARD}
	to test it
		set its name to "Ada Lovelace"
		expect its short name to be "Ada"
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/lib/card.test.ts")).toBe(`import { expect, test } from "vitest"

import { shortNameOf } from "./card"

test("test it", () => {
  const it = { name: "", score: 0, tags: [] }

  it.name = "Ada Lovelace"
  expect(shortNameOf(it)).toEqual("Ada")
})
`)
  })

  test("a value helper it can't write yet, a tag the profile doesn't map:  noted, and check() stops naming each", () => {
    const result = exported(`a "dice page" is a thing
	its "day" is the weekday number of now

	to draw it
		<dice-tray>{its day}</dice-tray>
`)
    expect(result.cantWrite.map((it) => it.what)).toEqual(["'weekdayNumberOf'", "the tag <dice-tray>"])
    expect(result.cantWrite[0]!.helper).toBe("weekdayNumberOf")
    expect(() => result.check()).toThrow(/can't write these yet:\n- 'weekdayNumberOf', in "the weekday number of now"/)
  })

  test("a line Spell can't read (I3):  noted with its parse error, never written as an empty value", () => {
    const { files, cantWrite } = exported(`a "greeting page" is a thing
	its "name" is text starting "world"

	to draw it
		<text>Hello {the name}</text>
`)
    expect(cantWrite.map(({ what, line }) => [what, line])).toEqual([
      ["a line Spell can't read", 'text starting "world"']
    ])
    expect(files.get("features/cards/pages/Greeting.tsx")).not.toContain("(() => {})()")
  })

  test("a value helper the profile names the app's own helper for:  called, and imported", () => {
    const { files, cantWrite } = exported(`a "post" is a thing
	its "sent" is a date
	its "sent at" is its sent as a date and time
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/lib/post.ts")).toBe(`import { formatDate } from "@/lib/utils"
import type { Post } from "../types"

export function sentAtOf(post: Post) {
  return formatDate(post.sent)
}
`)
  })

  test("a date in a view's words:  the app's helper, handed the date alone, never the view", () => {
    const { files, cantWrite } = exported(
      `a "sent note" is a view
	its "sent" is a date
	its "said" is
		return "Sent " + its sent
	to draw it
		<text>{its said}</text>

a "post page" is a thing
	to draw it
		<sent-note/>
`,
      { profile: { ...SAMPLE_OUTPUT_PROFILE, helpers: { dateShown: { use: "formatDate", from: "@/lib/utils" } } } }
    )
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/components/SentNote.tsx")).toContain("formatDate(sent)")
  })

  test("a thing that draws, made as a value:  a plain object, drawn by its item component", () => {
    const { files, cantWrite } = exported(`a "fact" is a thing
	its "label" is text
	its "value" is text
	to draw it
		<text>{its label}:  {its value}</text>

a "planet page" is a thing
	its "fact" is a fact
	to show the climate
		set the fact to a new fact with label "Climate", value = "arid"
	to draw it
		<stack>{draw the fact}</stack>
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/types.ts")).toContain("export type Fact = {")
    const page = files.get("features/cards/pages/Planet.tsx")!
    expect(page).toContain(`setFact({ label: "Climate", value: "arid" })`)
    expect(page).toContain("<FactItem fact={fact} />")
  })

  test("an app's view, changing itself:  its own state;  the app draws it as its component", () => {
    const { files, cantWrite } = exported(`a "counter" is a view
	its "count" is a number starting at 0
	to count up
		set the count to the count + 1
	to draw it
		<button onClick={count up}>{the count}</button>

counter app is an app
	"counter" is a new counter
	to draw it
		<stack>{draw the counter}</stack>
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/components/Counter.tsx")).toContain("const [count, setCount] = useState(0)")
    expect(files.get("features/cards/components/Counter.tsx")).toContain("setCount(count + 1)")
    expect(files.get("features/cards/pages/CounterApp.tsx")).toContain("<Counter />")
  })

  test("everything written:  check() hands back the files", () => {
    const result = exported(CARD)
    expect(result.check()).toBe(result.files)
  })
})

describe("ReactWriter:  drawing", () => {
  /** The drawing of a page whose `to draw it` is `drawing`, its file's `return`, and every note. */
  function drawn(drawing: string, more = "") {
    const result = exported(`a "shelf page" is a thing
	its "picked" is text
	its "words" is a list of text
${more}
	to draw it
${drawing
  .split("\n")
  .map((line) => `\t\t${line}`)
  .join("\n")}
`)
    const page = result.files.get("features/cards/pages/Shelf.tsx") ?? ""
    return { ...result, page, returned: page.slice(page.indexOf("  return ")) }
  }

  test('<stack direction="horizontal" spacing="xs" align="center">:  a flex div, the profile\'s gap', () => {
    const { returned, cantWrite } = drawn(
      `<stack direction="horizontal" spacing="xs" align="center"><text>Hi</text></stack>`
    )
    expect(cantWrite).toEqual([])
    expect(returned).toBe(`  return (
    <div className="flex items-center gap-1">
      <p>Hi</p>
    </div>
  )
}
`)
  })

  test('<stack spacing="xl">:  a column, the profile\'s spacing map;  justify and wrap as their classes', () => {
    const { returned } = drawn(`<stack spacing="xl" justify="between" wrap>{its picked}</stack>`)
    expect(returned).toContain(`<div className="flex flex-col flex-wrap justify-between gap-8">{picked}</div>`)
  })

  test('<header size="large">:  the profile\'s heading tag and classes;  <text color="grey" size="small" bold>, classes', () => {
    const { returned } = drawn(`<stack>
	<header size="large">Shelf</header>
	<text color="grey" size="small" bold>{its picked}</text>
	<text paragraph>Words</text>
</stack>`)
    expect(returned).toContain(`<h1 className="text-2xl font-semibold tracking-tight">Shelf</h1>`)
    expect(returned).toContain(`<p className="text-xs text-muted-foreground font-semibold">{picked}</p>`)
    expect(returned).toContain(`<p>Words</p>`)
  })

  test("block elements guessed (J16):  text alone on its line a <p>, a stack starting with a header a <section>", () => {
    const { returned } = drawn(`<stack>
	<header size="large">Shelf</header>
	<stack>
		<header size="medium">Picked</header>
		<text>{its picked}</text>
	</stack>
	<text>From <text bold>here</text>, and <link link="/x">there</link></text>
</stack>`)
    expect(returned).toContain(`<div className="flex flex-col">
      <h1 className="text-2xl font-semibold tracking-tight">Shelf</h1>
      <section className="flex flex-col">
        <h2 className="text-lg font-semibold">Picked</h2>
        <p>{picked}</p>
      </section>
      <p>`)
    expect(returned).toContain(`<span className="font-semibold">here</span>`)
  })

  test("the profile's textAlso (J16):  small print grey, unless the text says its colour", () => {
    const profile: OutputProfile = {
      ...SAMPLE_OUTPUT_PROFILE,
      layout: { ...SAMPLE_OUTPUT_PROFILE.layout, textAlso: { small: "text-muted-foreground" } }
    }
    const page = exported(
      `a "shelf page" is a thing
	to draw it
		<stack>
			<text size="small">Small</text>
			<text size="small" color="red">Red</text>
		</stack>
`,
      { profile }
    ).files.get("features/cards/pages/Shelf.tsx")!
    expect(page).toContain(`<p className="text-xs text-muted-foreground">Small</p>`)
    expect(page).toContain(`<p className="text-xs text-destructive">Red</p>`)
  })

  test("a thing's several elements with no stack (J16):  an <article>, the profile's classes or a column", () => {
    const contents = `a "shop page" is a thing
	its "products" is every product
	to draw it
		<stack>{draw each product in its products}</stack>

a product
	to draw it
		<header size="small">{its name}</header>
		<text>{its maker id}</text>
`
    const item = shop(contents).files.get("features/cards/components/ProductItem.tsx")!
    expect(item).toContain(`<article className="flex flex-col gap-2">
      <h3 className="text-base font-medium">{product.name}</h3>
      <p>{product.makerId}</p>
    </article>`)
    const profile: OutputProfile = { ...SHOP_PROFILE, layout: { ...SHOP_PROFILE.layout, article: "grid" } }
    expect(shop(contents, { profile }).files.get("features/cards/components/ProductItem.tsx")).toContain(
      `<article className="grid">`
    )
  })

  test("a layout word the profile has no class for:  left out, never guessed, with a warning", () => {
    const { cantWrite, warnings, returned } = drawn(`<text color="chartreuse">Hi</text>`)
    expect(cantWrite).toEqual([])
    expect(returned).toContain("<p>Hi</p>")
    expect(warnings).toContain(`<text color="chartreuse">:  the profile's layout has no class for it, so it's left out`)
  })

  test("<container>:  a div with the profile's container classes;  Spell UI's own words for it left out", () => {
    const { returned, cantWrite } = drawn(`<container text><text>Hi</text></container>`)
    expect(cantWrite).toEqual([])
    expect(returned).toContain(`<div className="mx-auto w-full max-w-5xl px-4">`)
  })

  test("<if> and <otherwise>:  a ternary;  <if> alone:  &&", () => {
    const { returned } = drawn(`<stack>
	<if its picked is "">
		<text>Nothing picked</text>
	</if>
	<otherwise>
		<text>{its picked}</text>
	</otherwise>
	<if its picked is "all">
		<text>Everything</text>
	</if>
</stack>`)
    expect(returned).toContain(`      {picked === "" ? (
        <p>Nothing picked</p>
      ) : (
        <p>{picked}</p>
      )}`)
    expect(returned).toContain(`{picked === "all" && <p>Everything</p>}`)
  })

  test("<for word in its words>:  a .map(), each with a key", () => {
    const { returned } = drawn(`<stack>
	<for word in its words>
		<text>{word}</text>
	</for>
</stack>`)
    expect(returned).toContain(`{words.map((word) => <p key={word}>{word}</p>)}`)
  })

  test("a link:  an <a>, another site's in a new tab, with the profile's classes", () => {
    const { returned } = drawn(`<text>From <link link="https://example.com">Example</link>.</text>`)
    expect(returned).toContain(`From{" "}`)
    expect(returned).toContain(`      <a
        className="text-primary underline-offset-4 hover:underline"
        href="https://example.com"
        target="_blank"
        rel="noopener noreferrer"
      >
        Example
      </a>`)
  })

  test("a drawing method of the page (`to draw its header`):  drawn where it's called, inline", () => {
    const { returned } = drawn(
      `<stack>{draw the title of it}</stack>`,
      `
	to draw its title
		<header size="medium">Shelf</header>
`
    )
    expect(returned).toContain(`    <div className="flex flex-col">
      <h2 className="text-lg font-semibold">Shelf</h2>
    </div>`)
  })

  test('<button icon="close" appearance="transparent">:  the app\'s Button, its values mapped, a lucide icon', () => {
    const { returned, files } = drawn(
      `<button icon="close" appearance="transparent" aria-label="Clear" onClick={clear it}/>`,
      `
	to clear it
		set its picked to ""
`
    )
    expect(returned).toContain(`<Button variant="ghost" aria-label="Clear" onClick={handleClear}>`)
    expect(returned).toContain(`<X aria-hidden />`)
    const page = files.get("features/cards/pages/Shelf.tsx")!
    expect(page).toContain(`import { X } from "lucide-react"`)
    expect(page).toContain(`import { Button } from "@/components/ui/button"`)
  })

  test("a Lucide name needs no map:  lucide-react's component of that name", () => {
    expect(lucideComponentName("lucide:arrow-up-right")).toBe("ArrowUpRight")
    expect(lucideComponentName("lucide:arrow-down-0-1")).toBe("ArrowDown01")
    expect(lucideComponentName("lucide:axis-3d")).toBe("Axis3d")
    expect(lucideComponentName("close")).toBeUndefined()
    const { returned, cantWrite } = drawn(`<button icon="lucide:rocket">Go</button>`)
    expect(cantWrite).toEqual([])
    expect(returned).toContain(`<Rocket aria-hidden />`)
  })

  test("an icon neither mapped nor Lucide's:  left out, with a warning", () => {
    const { cantWrite, warnings, returned } = drawn(`<button icon="unicorn">Go</button>`)
    expect(cantWrite).toEqual([])
    expect(returned).toContain(`<Button>Go</Button>`)
    expect(warnings).toContain(
      "The icon 'unicorn' is left out:  the profile's icons don't name it, and it isn't a Lucide name"
    )
  })

  test("<action>, a button for the component's own action:  the app's button, the action's words, its handler", () => {
    const { returned, cantWrite } = drawn(
      `<action "clear the shelf" appearance="transparent" />`,
      `
	to clear the shelf
		clear the picked
`
    )
    expect(cantWrite).toEqual([])
    expect(returned).toContain(`<Button variant="ghost" onClick={handleClearTheShelf}>Clear the shelf</Button>`)
  })

  test("a form on a thing the page holds:  controlled inputs, an input's action button after it, in a row", () => {
    const page = exported(`a "note" is a thing
	its "title" is text

a "notes page" is a thing
	its "draft" is a new note

	to draw it
		<form value={its draft}>
			<input name="title" placeholder="A note" fluid action>
				<button slot="action" color="primary" disabled={its draft's title is ""}>Add</button>
			</input>
		</form>
`).files.get("features/cards/pages/Notes.tsx")!
    expect(page).toContain(`  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <div className="flex gap-2">
        <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="A note" />
        <Button variant="default" disabled={draft.title === ""}>Add</Button>
      </div>
    </form>
  )`)
  })

  test("a Spell UI control in a form on the page itself:  its state, changed by its `ui-changed`", () => {
    const page = exported(`a "notes page" is a thing
	its "language" is text

	to draw it
		<form value={it}>
			<select name="language">
				<item value="fra">Français</item>
			</select>
		</form>
`).files.get("features/cards/pages/Notes.tsx")!
    expect(page).toContain(`<UiSelect value={language} onUiChanged={(event) => setLanguage(event.detail.value)}>`)
  })

  test("a Spell UI control that may send several values (P10):  its text, as the field holds text", () => {
    const manifest = {
      modules: [
        {
          declarations: [
            {
              tagName: "ui-select",
              attributes: [{ name: "value" }],
              events: [{ name: "ui-changed", type: { text: "CustomEvent<{ value: string | string[] }>" } }]
            },
            { tagName: "ui-item", attributes: [{ name: "value" }] }
          ]
        }
      ]
    }
    const page = exported(
      `a "notes page" is a thing
	its "language" is text

	to draw it
		<form value={it}>
			<select name="language">
				<item value="fra">Français</item>
			</select>
		</form>
`,
      { elements: ReactElements.fromManifest(manifest, "app") }
    ).files.get("features/cards/pages/Notes.tsx")!
    expect(page).toContain(`onUiChanged={(event) => setLanguage(String(event.detail.value))}`)
  })

  test('a view of ours with a slot, `<children name="actions"/>`:  a prop;  `in="actions"` fills it', () => {
    const { files, cantWrite } = exported(`a "pill" is a thing
	its "label" is text
	to draw it
		<stack direction="horizontal">
			<text>{its label}</text>
			<children name="actions"/>
		</stack>

a "board page" is a thing
	to draw it
		<pill label="Open">
			<button in="actions">Close</button>
		</pill>
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/components/Pill.tsx")).toBe(`import type { ReactNode } from "react"

export function Pill({ label, actions }: { label: string; actions?: ReactNode }) {
  return (
    <div className="flex">
      <p>{label}</p>
      {actions}
    </div>
  )
}
`)
    const page = files.get("features/cards/pages/Board.tsx")!
    expect(page).toContain(`import { Pill } from "../components/Pill"`)
    expect(page).toContain(`return <Pill label="Open" actions={<Button>Close</Button>} />`)
  })

  test("a view of ours in another file, drawn by its element's tag, its project's name first:  its component", () => {
    // `a "..." is a view` has an element of its own, so Spell reads `<queue-panel>` as `<test-project-queue-panel>`
    const { scope, files: parsed } = parseSpellProject(
      [
        {
          path: "/Triage.spell",
          contents: `a "triage page" is a thing
	to draw it
		<queue-panel queue="Billing">
			<text>Waiting on a reply</text>
			<button in="tools">Assign</button>
		</queue-panel>
`
        },
        {
          path: "/Panels.spell",
          contents: `a "queue panel" is a view
	its "queue" is text
	to draw it
		<stack spacing="sm">
			<header size="small">{its queue}</header>
			<children/>
			<children name="tools"/>
		</stack>
`
        }
      ],
      { projectPath: "@acme/desk" }
    )
    const tags: string[] = []
    P.forEachNode(parsed[0]!.match?.AST, (node) => {
      if (node instanceof P.ASTJSXElement) tags.push(node.tagName)
    })
    expect(tags[0]).toBe("test-project-queue-panel")
    const { files, cantWrite } = ReactWriter.exportProject({
      parts: parsed.map((file) => file.match?.AST),
      scope,
      profile: SAMPLE_OUTPUT_PROFILE,
      feature: "desk",
      elements: ELEMENTS
    })
    expect(cantWrite).toEqual([])
    expect(files.get("features/desk/components/QueuePanel.tsx")).toContain(
      "export function QueuePanel({ queue, children, tools }"
    )
    expect(files.get("features/desk/pages/Triage.tsx")).toBe(`import { Button } from "@/components/ui/button"
import { QueuePanel } from "../components/QueuePanel"

export default function Triage() {
  return (
    <QueuePanel queue="Billing" tools={<Button>Assign</Button>}>
      <span>Waiting on a reply</span>
    </QueuePanel>
  )
}
`)
  })

  test("a view named `... page` that's drawn by its tag is a view;  one that draws nothing, the view it's built on", () => {
    const { files, cantWrite } = exported(`a "desk page" is a view
	its "queue" is text
	to draw it
		<stack spacing="lg">
			<header size="large">{its queue}</header>
			<children/>
		</stack>

a "ticket list" is a view
	its "heading" is text
	to draw it
		<header size="small">{its heading}</header>

a "queue view" is a ticket list

a "triage page" is a thing
	to draw it
		<desk-page queue="Billing">
			<queue-view heading="Unassigned"/>
		</desk-page>
`)
    expect(cantWrite).toEqual([])
    expect([...files.keys()]).toEqual([
      "features/cards/components/DeskPage.tsx",
      "features/cards/components/TicketList.tsx",
      "features/cards/pages/Triage.tsx"
    ])
    expect(files.get("features/cards/pages/Triage.tsx")).toBe(`import { DeskPage } from "../components/DeskPage"
import { TicketList } from "../components/TicketList"

export default function Triage() {
  return (
    <DeskPage queue="Billing">
      <TicketList heading="Unassigned" />
    </DeskPage>
  )
}
`)
  })

  test("a view built on another, with members of its own:  its own component, holding that one's members and drawing", () => {
    const { files, cantWrite } = exported(`a "ticket list" is a view
	its "heading" is text
	to draw it
		<header size="small">{its heading}</header>

a "queue view" is a ticket list
	its "page size" is a number
	its "heading" is "Queue"

a "triage page" is a thing
	to draw it
		<queue-view page-size={5}/>
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/components/QueueView.tsx")).toContain(
      "export function QueueView({ pageSize }: { pageSize: number }) {"
    )
    expect(files.get("features/cards/components/QueueView.tsx")).toContain(`const heading = "Queue"`)
  })

  test("a view built on one that draws nothing (its words worked out from a status):  those members its own", () => {
    const { files, cantWrite } = exported(`a "toned view" is a view
	its "status" is text
	its "words" is
		return its status as upper case

a "status chip" is a toned view
	its "says" is text
	to draw it
		<text>{its says or its words}</text>

a "triage page" is a thing
	to draw it
		<status-chip status="open"/>
`)
    expect(cantWrite).toEqual([])
    const chip = files.get("features/cards/components/StatusChip.tsx")!
    // `says`, which its one drawing leaves out:  optional, "" when not given
    expect(chip).toContain(`export function StatusChip({ status, says = "" }: { status: string; says?: string }) {`)
    expect(chip).toContain("const words = status.toLocaleUpperCase()")
    expect(chip).toContain("{says || words}")
  })

  test("an app with no Spell UI (`spellUi: false`):  a tag with no component of the app's is noted, with its page", () => {
    const result = exported(RATED_PAGE, { profile: NO_SPELL_UI })
    const { files, cantWrite, setup } = result
    expect(cantWrite).toEqual([
      {
        what: "the tag <rating>, in page 'ReviewPage'",
        line: `<rating value="3"/>`,
        why: "the profile names no component of the app's for it (`ui`), and the app ships no Spell UI (`spellUi: false`)"
      }
    ])
    expect(() => result.check()).toThrow(
      `- the tag <rating>, in page 'ReviewPage', in "<rating value="3"/>":  the profile`
    )
    expect(setup).toEqual([])
    expect([...files.keys()].filter((path) => path.includes("spell-ui"))).toEqual([])
  })

  test("an app with no Spell UI, every tag a component of the app's:  nothing written names spell-ui", () => {
    const rating = { component: "Stars", from: "@/components/ui/stars" }
    const strict = exported(RATED_PAGE, { profile: { ...NO_SPELL_UI, ui: { ...NO_SPELL_UI.ui, rating } } })
    expect(strict.cantWrite).toEqual([])
    expect(strict.setup).toEqual([])
    expect(strict.warnings).toEqual([])
    expect([...strict.files.keys()]).toEqual(["features/cards/pages/Review.tsx"])
    expect(strict.files.get("features/cards/pages/Review.tsx")).toContain(`<Stars value="3" />`)
    for (const code of strict.files.values()) expect(code).not.toContain("spell-ui")
    // left out, as before:  the same page, the unmapped tag through Spell UI's wrapper, with its shared files
    const loose = exported(RATED_PAGE)
    expect(loose.cantWrite).toEqual([])
    expect(loose.files.get("features/cards/pages/Review.tsx")).toContain(
      `import { UiRating } from "@/components/spell-ui/UiRating"`
    )
    expect([...loose.files.keys()].filter((path) => path.startsWith("components/spell-ui/")).sort()).toEqual([
      "components/spell-ui/UiRating.tsx",
      "components/spell-ui/spell-ui.css",
      "components/spell-ui/spellUiTheme.ts",
      "components/spell-ui/useElement.ts"
    ])
    expect(loose.setup.length).toBeGreaterThan(0)
  })

  test("an app with no Spell UI, its profile asking for a wrapper (`ui.tree`):  noted once, the profile's to fix", () => {
    const { cantWrite } = exported(RATED_PAGE, { profile: { ...SAMPLE_OUTPUT_PROFILE, spellUi: false } })
    expect(cantWrite.map((it) => it.what)).toEqual([
      "the profile's ui.tree, Spell UI's <ui-tree> through a wrapper",
      "the tag <rating>, in page 'ReviewPage'"
    ])
    expect(cantWrite[0]!.why).toBe(
      "the profile says the app ships no Spell UI (`spellUi: false`):  name the app's component for it, or take it out"
    )
  })

  test("Spell UI's element the app lacks:  its wrapper, its parts as props", () => {
    const { files, cantWrite, warnings, setup } = shop(`a review
	to draw it
		<ui-comment collapsed>
			<content>
				<author>A buyer</author>
				<description>{its says}</description>
			</content>
		</ui-comment>

a "shop page" is a thing
	its "reviews" is every review
	to draw it
		<stack>{draw each review in its reviews}</stack>
`)
    expect(cantWrite).toEqual([])
    expect(warnings).toEqual([])
    expect(files.get("features/cards/components/ReviewItem.tsx"))
      .toBe(`import { UiComment } from "@/components/spell-ui/UiComment"
import type { Review } from "../types"

export function ReviewItem({ review }: { review: Review }) {
  return <UiComment collapsed author={<>A buyer</>} description={review.says} />
}
`)
    // its wrapper, from Spell UI's element list (P10;  the root's too, when the list has it), and what the app's setup needs
    expect([...files.keys()].filter((path) => path.startsWith("components/spell-ui/"))).toEqual([
      "components/spell-ui/UiComment.tsx",
      "components/spell-ui/useElement.ts",
      "components/spell-ui/spellUiTheme.ts",
      "components/spell-ui/spell-ui.css"
    ])
    expect(files.get("components/spell-ui/UiComment.tsx")).toContain("author?: ReactNode")
    expect(setup.join("\n")).toContain('dedupe: ["solid-js", "@solidjs/web"]')
    expect(files.get("features/cards/pages/Shop.tsx")).toBe(`import { useGetReviewsQuery } from "../api"
import { ReviewItem } from "../components/ReviewItem"

export default function Shop() {
  const { data: reviews } = useGetReviewsQuery()

  return (
    <div className="flex flex-col">
      {reviews?.map((review) => <ReviewItem key={review.id} review={review} />)}
    </div>
  )
}
`)
  })

  test("an attribute Spell UI's element list doesn't have:  left out, with a warning;  its event as the wrapper's", () => {
    const { returned, warnings } = drawn(
      `<rating value={its picked} sparkly onChanged={clear it}/>`,
      `
	to clear it
		set its picked to ""
`
    )
    expect(returned).toContain(`<UiRating value={picked} onUiChanged={handleClear} />`)
    expect(warnings).toEqual(["<ui-rating> has no attribute 'sparkly' in Spell UI's element list:  left out"])
  })

  test("Spell UI's element list:  none handed in, or Spell's own, warns", () => {
    expect(exported(CARD, { elements: undefined }).warnings).toEqual([
      "Spell UI's element list wasn't handed in:  its tags and attributes weren't checked"
    ])
    expect(exported(CARD, { elements: ReactElements.fromManifest(MANIFEST, "spell") }).warnings[0]).toMatch(
      /checked against Spell's own element list/
    )
  })

  test("a page named as its file is takes the file's capitals (J6):  JSONPlaceholder.spell's page is JsonPlaceholder", () => {
    const { files } = exported(
      `a "jsonplaceholder page" is a thing
	its "picked" is text
`,
      {
        path: "/JSONPlaceholder.spell"
      }
    )
    expect([...files.keys()]).toEqual(["features/cards/pages/JsonPlaceholder.tsx"])
    expect(files.get("features/cards/pages/JsonPlaceholder.tsx")).toContain("export default function JsonPlaceholder()")
  })
})

describe("ReactWriter:  data", () => {
  /** A shop page that reads one product, two lists of them, and adds one;  each product removes itself. */
  const SHOP_PAGE = `a "shop page" is a thing
	"new product" is a new product with maker id = 1
	its "featured" is the product whose id is 7
	its "products" is every product where its maker id is 1
	its "in stock" is every product where its in stock is yes

	to add the new product
		add its new product to the saved products

	to draw it
		<stack>
			<header>{its featured's name}</header>
			<button onClick={add the new product}>Add</button>
			{draw the list of it}
			<for product in its in stock>
				<text>{the name of the product}</text>
			</for>
		</stack>

	to draw its list
		for product in its products
		while waiting: <loader visible inline text>{"Asking"}</loader>
		if that fails say "Can't reach the shop."

a product
	to draw it
		<stack>
			<text>{its name}</text>
			<button onClick={remove it from the saved products}>Remove</button>
			<stack>{draw each review in its reviews}</stack>
		</stack>

a review
	to draw it
		<text>{its says}</text>
`

  test("reads:  one by its id, a list the server filters, a list filtered here", () => {
    const { page, cantWrite } = shop(SHOP_PAGE)
    expect(cantWrite).toEqual([])
    expect(page).toContain(`  const { data: featured } = useGetProductQuery(7)
  const { data: products, isLoading: productsLoading, error: productsError } = useGetProductsQuery({ makerId: MAKER_ID })
  const { data: allInStock } = useGetProductsQuery()`)
    expect(page).toContain(
      `const inStock = useMemo(() => allInStock?.filter((product) => product.inStock === true), [allInStock])`
    )
    expect(page).toContain(`{inStock?.map((product) => <p key={product.id}>{product.name}</p>)}`)
    expect(page).toContain(`<h2 className="text-lg font-semibold">{featured?.name}</h2>`)
  })

  test("a read drawn while waiting, and failing:  a loader, its words, then the list", () => {
    const { page } = shop(SHOP_PAGE)
    expect(page).toContain(`      {productsLoading ? (
        <LoadingText message="Asking" />
      ) : productsError ? (
        <p className="text-sm text-destructive">Can't reach the shop.</p>
      ) : (
        products?.map((product) => <ProductItem key={product.id} product={product} />)
      )}`)
  })

  test("writes:  an add awaited in its handler, a remove called from the item's button", () => {
    const { page, files } = shop(SHOP_PAGE)
    expect(page).toContain(`  const [addProduct] = useAddProductMutation()`)
    expect(page).toContain(`  async function handleAddTheNewProduct() {
    await addProduct(newProduct).unwrap()
  }`)
    expect(page).toContain(`useState<Omit<Product, "id">>({ name: "", makerId: MAKER_ID, inStock: false })`)
    const item = files.get("features/cards/components/ProductItem.tsx")!
    expect(item).toContain(`  const { data: reviews } = useGetProductReviewsQuery(product.id)
  const [removeProduct] = useRemoveProductMutation()`)
    expect(item).toContain(`<Button onClick={() => removeProduct(product.id)}>Remove</Button>`)
  })

  test("api.ts:  ONE endpoint for every read of a list, its filters optional;  the tag types it adds", () => {
    const { api, tagTypes } = shop(SHOP_PAGE)
    expect(api).toContain(
      `export const cardsApi = deskApi.enhanceEndpoints({ addTagTypes: ["Product", "Review"] }).injectEndpoints({`
    )
    expect(api).toContain(`    getProducts: builder.query<Product[], { makerId?: number } | void>({
      query: (params) => ({ url: "/shop/products", params }),`)
    expect(api).toContain(`    getProduct: builder.query<Product, number>({
      query: (id) => \`/shop/products/\${id}\`,`)
    expect(api).toContain(`    getProductReviews: builder.query<Review[], number>({
      query: (id) => \`/shop/products/\${id}/reviews\`,`)
    expect(api).toContain(`    removeProduct: builder.mutation<void, number>({`)
    expect(api).toContain(`    addProduct: builder.mutation<Product, Omit<Product, "id">>({`)
    expect(tagTypes).toEqual(["Product", "Review"])
  })

  test("the profile's names for types, and its id type, show in types.ts and api.ts", () => {
    const renamed = shop(SHOP_PAGE, {
      profile: { ...SHOP_PROFILE, names: { types: { Product: "ShopProduct" } } }
    })
    expect(renamed.files.get("features/cards/types.ts")).toContain("export type ShopProduct = {")
    expect(renamed.api).toContain("builder.query<ShopProduct[]")
    const strings = shop(SHOP_PAGE, {
      profile: { ...SHOP_PROFILE, data: { ...SHOP_PROFILE.data, idType: "string" } }
    })
    expect(strings.files.get("features/cards/types.ts")).toContain("  id: string")
    expect(strings.api).toContain("getProduct: builder.query<Product, string>")
  })

  test("the profile's tag types (J17):  a type mapped to the app's own tag, which api.ts needn't add", () => {
    const { api, tagTypes } = shop(SHOP_PAGE, {
      profile: { ...SHOP_PROFILE, data: { ...SHOP_PROFILE.data, tags: { Product: "Ticket" } } }
    })
    expect(api).toContain(
      `export const cardsApi = deskApi.enhanceEndpoints({ addTagTypes: ["Review"] }).injectEndpoints({`
    )
    expect(api).toContain(`providesTags: (_result, _error, id) => [{ type: "Ticket", id }]`)
    expect(api).toContain(`invalidatesTags: [{ type: "Ticket", id: "LIST" }]`)
    expect(tagTypes).toEqual(["Ticket", "Review"])
  })

  test('a checkbox\'s label:  around it ("wrap"), or its own <label htmlFor> beside it, by its id ("for", J20)', () => {
    const contents = `a "shop page" is a thing
	its "products" is every product
	to draw it
		<stack>{draw each product in its products}</stack>

a product
	to draw it
		<form value={it}>
			<ui-checkbox name="in stock" label={its name} />
		</form>
`
    const wrapped = shop(contents).files.get("features/cards/components/ProductItem.tsx")!
    expect(wrapped).toContain(`<label className="flex items-center gap-2 text-sm">`)
    const ui = SHOP_PROFILE.ui as Record<string, ComponentMap>
    const profile: OutputProfile = {
      ...SHOP_PROFILE,
      ui: { ...SHOP_PROFILE.ui, checkbox: { ...ui.checkbox!, label: "for" } },
      layout: { ...SHOP_PROFILE.layout, labelFor: { row: "flex items-center gap-2", label: "text-sm" } }
    }
    const item = shop(contents, { profile }).files.get("features/cards/components/ProductItem.tsx")!
    expect(item).toContain(`  const [updateProduct] = useUpdateProductMutation()
  const id = \`product-\${product.id}\``)
    expect(item).toContain(`<div className="flex items-center gap-2">
      <Checkbox
        id={id}`)
    expect(item).toContain(`<label htmlFor={id} className="text-sm">{product.name}</label>`)
  })

  test("a place that keeps nothing (J14):  a write puts its change into the lists read, never reading them again", () => {
    const { api } = shop(SHOP_PAGE, {
      profile: {
        ...SHOP_PROFILE,
        data: { ...SHOP_PROFILE.data, places: { "@acme/shop#shop": { base: "/shop", keepsNothing: true } } }
      }
    })
    expect(api).not.toContain("invalidatesTags")
    expect(api).toContain(`    addProduct: builder.mutation<Product, Omit<Product, "id">>({
      query: (body) => ({ url: "/shop/products", method: "POST", body }),
      // shop keeps nothing:  the change goes into what was read, never read again
      async onQueryStarted(_body, { dispatch, getState, queryFulfilled }) {
        try {
          const { data: added } = await queryFulfilled
          for (const args of cardsApi.util.selectCachedArgsForQuery(getState(), "getProducts"))
            dispatch(cardsApi.util.updateQueryData("getProducts", args, (products) => {
              products.push(added)
            }))
        } catch {
          // the write failed:  what was read stays as it was
        }
      }
    })`)
    expect(api).toContain(`      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        try {
          await queryFulfilled
          for (const args of cardsApi.util.selectCachedArgsForQuery(getState(), "getProducts"))
            dispatch(cardsApi.util.updateQueryData("getProducts", args, (products) => products.filter((it) => it.id !== id)))`)
  })

  test("a new thing a form fills in (J19):  a state for each field it changes;  a value written twice, a constant", () => {
    const { page, cantWrite } = shop(`a "shop page" is a thing
	"new product" is a new product with maker id = 1
	its "products" is every product where its maker id is 1

	to add the new product
		add its new product to the saved products
		set its new product to a new product with maker id = 1

	to draw it
		<stack>
			<form value={its new product}>
				<input name="name" aria-label="Name" />
			</form>
			<button disabled={its new product's name is ""} onClick={add the new product}>Add</button>
			{draw the list of it}
			{draw the other list of it}
		</stack>

	to draw its list
		for product in its products
		if that fails say "Can't reach the shop."

	to draw its other list
		for product in its products
		if that fails say "Can't reach the shop."

a product
	to draw it
		<text>{its name}</text>
`)
    expect(cantWrite).toEqual([])
    expect(page).toContain(`const MAKER_ID = 1
const FAILED_MESSAGE = "Can't reach the shop."`)
    expect(page).toContain(`  const [newName, setNewName] = useState("")`)
    expect(page).toContain(`useGetProductsQuery({ makerId: MAKER_ID })`)
    expect(page).toContain(`    await addProduct({ name: newName, makerId: MAKER_ID, inStock: false }).unwrap()
    setNewName("")`)
    expect(page).toContain(`value={newName}`)
    expect(page).toContain(`onChange={(event) => setNewName(event.target.value)}`)
    expect(page).toContain(`disabled={newName === ""}`)
    expect(page).toContain(`<p className="text-sm text-destructive">{FAILED_MESSAGE}</p>`)
  })

  test("the app's own endpoint, for the same method and path:  its hook, not a new one", () => {
    const { page, api } = shop(SHOP_PAGE, {
      endpoints: [
        { method: "GET", path: "/shop/products/:id", hook: "useProductQuery", from: "@/features/catalog/api" }
      ]
    })
    expect(page).toContain(`import { useProductQuery } from "@/features/catalog/api"`)
    expect(page).toContain(`const { data: featured } = useProductQuery(7)`)
    expect(api).not.toContain("getProduct:")
  })

  test("a place checked every 30 seconds:  every hook polls", () => {
    expect(shop(SHOP_PAGE).page).not.toContain("POLLING")
    const polled = exported(
      `${SHOP.replace(`"https://shop.example.com"`, `"https://shop.example.com"\n\tcheck it every 30 seconds`)}\n${SHOP_PAGE}`,
      {
        profile: SHOP_PROFILE
      }
    ).files.get("features/cards/pages/Shop.tsx")!
    expect(polled).toContain(`// the place's "check it every 30 seconds"
const POLLING = { pollingInterval: 30_000, skipPollingIfUnfocused: true }`)
    expect(polled).toContain(`const { data: featured } = useGetProductQuery(7, POLLING)`)
    expect(polled).toContain(`const { data: allInStock } = useGetProductsQuery(undefined, POLLING)`)
  })

  test("a list shown in a table:  the profile's table component, a column a cell", () => {
    const { page, cantWrite } = shop(`a "shop page" is a thing
	its "products" is every product
	to draw it
		for product in its products
			<cell "Name">{the name of the product}</cell>
			<cell "Maker">{the maker id of the product}</cell>
		while waiting: <loader visible inline text>{"Asking"}</loader>
		if that fails say "Can't reach the shop."
		show them in: <table></table>
`)
    expect(cantWrite).toEqual([])
    expect(page).toContain(
      `  const { data: products, isLoading: productsLoading, error: productsError } = useGetProductsQuery()`
    )
    expect(page).toContain(`    <DataTable
      ariaLabel="Products"
      columns={[
        { id: "Name", header: "Name", cell: (product: Product) => product.name },
        { id: "Maker", header: "Maker", cell: (product: Product) => product.makerId }
      ]}
      rows={products ?? []}
      getRowId={(product) => String(product.id)}
      loading={productsLoading}
      error={productsError ? "Can't reach the shop." : undefined}
    />`)
  })

  test("a list of things by a code, sent as a map by it:  read as the list, as the core reads it", () => {
    const { files, cantWrite } = exported(
      `atlas is a web server at "https://atlas.example.com"

a "country" is a thing
	it is loaded from "/countries"
	its "currencies" is a list of currencies
	its "languages" is a list of languages

a "currency" is a thing
	its "code" is text
	its "name" is text
	its "symbol" is text

a "language" is a thing
	its "code" is text
	its "name" is text

an "atlas page" is a thing
	its "countries" is every country
	to draw it
		for country in its countries
			<cell "Money">{its currencies}</cell>
		show them in: <table></table>
`,
      {
        profile: {
          ...SHOP_PROFILE,
          data: { ...SHOP_PROFILE.data, places: { "@acme/shop#atlas": { base: "/atlas" } } }
        }
      }
    )
    const api = files.get("features/cards/api.ts") ?? ""
    expect(cantWrite).toEqual([])
    expect(api).toContain(
      `transformResponse: (rows: Country[]) => rows.map((row: Country) => ({ ...row, currencies: listByCode(row.currencies, "code"), languages: listByCode(row.languages, "code", "name") })),`
    )
    expect(api).toContain("function listByCode<T>(map: T[] | undefined, key: string, only?: string): T[] {")
  })

  test("a table's name for a screen reader:  its own aria-label", () => {
    const { page } = shop(`a "shop page" is a thing
	its "products" is every product
	to draw it
		for product in its products
			<cell "Name">{the name of the product}</cell>
		show them in: <table aria-label="Stock"></table>
`)
    expect(page).toContain(`ariaLabel="Stock"`)
  })

  test("a place the profile doesn't map:  noted, never guessed", () => {
    const { cantWrite } = shop(SHOP_PAGE, { profile: SAMPLE_OUTPUT_PROFILE })
    expect(cantWrite.map((it) => it.what)).toContain("the place '@acme/shop#shop'")
  })

  test("a read looked through with a loop's value:  every thing read by the component's hook, looked through there", () => {
    const { page, cantWrite } = shop(`a "shop page" is a thing
	its "names" is a list of text
	to draw it
		<stack>
			<for wanted in its names>
				<text>{the maker id of (the first product where its name is wanted)}</text>
			</for>
		</stack>
`)
    expect(cantWrite).toEqual([])
    expect(page).toContain(`  const { data: products } = useGetProductsQuery()`)
    expect(page).toContain(`(products ?? []).filter((product: Product) => product.name === wanted)`)
  })

  test("a read whose getter sets a value first (`set wanted to ...`, then reads with it):  the value in the hook's call", () => {
    const { page, cantWrite } = shop(`a "shop page" is a thing
	its "maker" is a number
	its "made" is
		set wanted to its maker + 1
		set first to wanted
		return every product where its maker id is first
	to draw it
		<for product in its made>
			<text>{its name}</text>
		</for>
`)
    expect(cantWrite).toEqual([])
    expect(page).toContain("useGetProductsQuery({ makerId: (maker + 1) })")
    expect(page).not.toMatch(/wanted|first/)
  })

  test("a thing's derived value that reads a place:  no `lib/` function of its, nor of one using it;  noted where it's used", () => {
    const basket = `a "basket" is a thing
	its "maker" is a number
	its "label" is "Maker " + its maker
	its "made" is every product where its maker id is its maker
	its "count" is the number of items in its made
`
    const unused = shop(`${basket}
a "shop page" is a thing
	its "basket" is a new basket with maker = 1
	to draw it
		<text>{its basket's label}</text>
`)
    expect(unused.cantWrite).toEqual([])
    const lib = unused.files.get("features/cards/lib/basket.ts") ?? ""
    expect(lib).toContain("export function labelOf(")
    expect(lib).not.toMatch(/madeOf|countOf/)
    const used = shop(`${basket}
a "shop page" is a thing
	its "basket" is a new basket with maker = 1
	to draw it
		<text>{its basket's count}</text>
`)
    expect(used.cantWrite.map((it) => [it.what, it.why])).toEqual([
      ["'count'", "it reads a place, and only a page, a view or a thing's drawing reads one"]
    ])
  })

  test("the first few of a read the server filters (`the first 3 products where its maker id is 1`):  its size asked, or said", () => {
    const { page, cantWrite, warnings } = shop(`a "shop page" is a thing
	its "few" is the first 3 products where its maker id is 1
	to draw it
		<text>{the number of items in its few}</text>
`)
    expect(cantWrite).toEqual([])
    expect(page).toContain(`useGetProductsQuery({ makerId: 1 })`)
    // the sample's place says nothing of how many it gives at a time:  every one it sends, and said
    expect(warnings.some((it) => it.startsWith("the first 3 products"))).toBe(true)
  })

  test("a list under a loop's thing, read inside the loop:  noted, as a hook can't run in a loop", () => {
    const { cantWrite } = shop(`a "shop page" is a thing
	its "products" is every product
	to draw it
		<stack>
			<for product in its products>
				<stack>{draw each review in the reviews of the product}</stack>
			</for>
		</stack>

a review
	to draw it
		<text>{its says}</text>
`)
    expect(cantWrite.map((it) => it.what)).toEqual(["'reviews', read inside a loop"])
  })
})

describe("ReactWriter:  steps and actions", () => {
  /** A page that draws a view it makes, reads products as it draws, and restocks them in a handler. */
  const RESTOCK = `a "page top" is a view
	its "title" is text
	to draw it
		<header>{its title}</header>

a "shop page" is a thing
	its "picked" is text
	to draw it
		if its picked is ""
			draw (a new page top with title = "Shop")
		<stack>
			<for product in every product>
				<text>{its name}</text>
			</for>
		</stack>

	to restock
		for product in every product where its in stock is no
			set the in stock of product to yes
			add product to the products
		add (a new product with name "Tea") to the products
`

  test("a view made as a value, drawn:  its component;  a drawing's steps before it:  its ifs, as JSX's", () => {
    const { page, cantWrite } = shop(RESTOCK)
    expect(cantWrite).toEqual([])
    expect(page).toContain(`import { PageTop } from "../components/PageTop"`)
    expect(page).toContain(`    <>
      {picked === "" && <PageTop title="Shop" />}
      <div className="flex flex-col">`)
  })

  test("a drawing that returns first when there's nothing to draw:  an early return, then its JSX", () => {
    const { files, cantWrite } = exported(`a "stock stamp" is a view
	its "counted" is text
	its "by" is text
	to draw it
		// nothing counted yet:  nothing drawn
		if its counted is nothing
			return
		if its by is ""
			return <text>{its counted}</text>
		<stack direction="horizontal">
			<text>{its counted}</text>
			<text>{its by}</text>
		</stack>
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/components/StockStamp.tsx")).toContain(`  if (counted === undefined) return null

  if (by === "") return <p>{counted}</p>

  return (
    <div className="flex">
      <p>{counted}</p>
      <p>{by}</p>
    </div>
  )
}`)
  })

  test("a list read where it's drawn:  the component's hook, named for the things", () => {
    const { page } = shop(RESTOCK)
    expect(page).toContain(`  const { data: products } = useGetProductsQuery()`)
    expect(page).toContain(`{products?.map((product) => <p key={product.id}>{product.name}</p>)}`)
  })

  test("a handler's read:  its lazy hook, asked when it runs;  each thing a loop changes, a copy", () => {
    const { page, api } = shop(RESTOCK)
    expect(page).toContain(`  const [getProducts] = useLazyGetProductsQuery()`)
    expect(page).toContain(`  async function handleRestock() {
    for (const product of (await getProducts().unwrap()).filter((product) => product.inStock === false).map((thing) => ({ ...thing }))) {
      product.inStock = true
      await updateProduct(product).unwrap()
    }
    await addProduct({ name: "Tea", makerId: 0, inStock: false }).unwrap()
  }`)
    expect(api).toContain(`  useGetProductsQuery,\n  useLazyGetProductsQuery,`)
  })

  /** A view that edits a copy of a product, and a page that asks its place again. */
  const EDITOR = `a "product editor" is a view
	its "product" is a product
	its "draft" is a draft of its product

	to save it
		save its draft

	to cancel it
		discard its draft

	to draw it
		<form value={its draft}>
			<input name="name"/>
			<button onClick={save it}>Save</button>
			<button onClick={cancel it}>Cancel</button>
		</form>

a "shop page" is a thing
	its "products" is every product
	to retry
		try again
	to draw it
		<stack>
			<for product in its products>
				<text>{its name}</text>
			</for>
			<button onClick={retry}>Try again</button>
			<action "undo"/>
		</stack>
`

  test("a draft:  a copy in its state;  saved, its update;  discarded, copied again", () => {
    const { files, cantWrite } = shop(EDITOR)
    expect(cantWrite).toEqual([])
    const editor = files.get("features/cards/components/ProductEditor.tsx")!
    expect(editor).toContain(`  const [draft, setDraft] = useState<Product>(() => ({ ...product }))`)
    expect(editor).toContain(`    await updateProduct(draft).unwrap()`)
    expect(editor).toContain(`    setDraft({ ...product })`)
    expect(editor).toContain(
      `<Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />`
    )
  })

  test("try again:  each of the component's reads asked again, its refetch", () => {
    const { page } = shop(EDITOR)
    expect(page).toContain(`  const { data: products, refetch: productsRefetch } = useGetProductsQuery()`)
    expect(page).toContain(`  function handleRetry() {
    productsRefetch()
  }`)
  })

  test('<action "undo">, Spell\'s own undo:  left out, with a warning', () => {
    const { page, warnings } = shop(EDITOR)
    expect(page).not.toContain("undo")
    expect(warnings).toContain(`<action "undo">, a button for Spell's own undo, is left out:  the app has none`)
  })

  test("a list made in a derived value, added to:  changed in place;  one a thing made there holds, too", () => {
    const { page, cantWrite } = shop(`a "shelf" is a thing
	its "name" is text
	its "goods" is a list of products

a "shop page" is a thing
	its "shelves" is
		set found to a new list of shelves
		for product in every product
			set shelf to the first shelf in found where its name is the product's name
			if shelf does not exist
				set shelf to a new shelf with name = the product's name
				add shelf to found
			add product to the shelf's goods
		return found
	to draw it
		<text>{the number of shelves in its shelves}</text>
`)
    expect(cantWrite).toEqual([])
    expect(page).toContain(`        found.push(shelf)`)
    expect(page).toContain(`        shelf = { name: product.name, goods: [] }`)
    expect(page).toContain(`      shelf?.goods.push(product)`)
  })

  test("a loop over a list a thing declares (`for product in its goods`):  a `for...of`, never core's loop", () => {
    const { files, cantWrite } = shop(`a "shelf" is a thing
	its "name" is text
	its "goods" is a list of products
	its "named" is
		set found to a new list of text
		for product in its goods
			if product's name is not ""
				add product's name to found
		return found

a "shop page" is a thing
	its "shelf" is a shelf
	to draw it
		<text>{the number of items in its shelf's named}</text>
`)
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/lib/shelf.ts")).toContain(`  for (const product of shelf.goods) {
    if (product.name !== "") found.push(product.name)
  }`)
  })

  test("value helpers:  a loop in turn, characters, upper case, pause, dialog, short date, a date joined", () => {
    const { files, cantWrite } = shop(`a "sale" is a thing
	its "ends" is a date
	its "said" is
		return "" & its ends

a "board" is a view
	its "wanted" is text starting at ""
	its "stock" is a list of products
	its "ends" is a date
	its "shout" is
		return its wanted as upper case
	its "first one" is
		set looking to its wanted
		return the first item of (products in its stock where its name is looking)
	its "in store" is
		return the products in its stock where its in stock is yes
	its "letters" is
		return the characters of its wanted
	to ring
		pause for 50 msec
		alert "Closing soon" titled "Shop"
		alert "Closing"
		if its ends as a short date is now as a short date
			set its wanted to "today"
	to draw it
		<button onClick={ring it}>{its shout}</button>

board app is an app
	"board" is a new board
	to draw it
		<stack>{draw the board}</stack>
`)
    const page = files.get("features/cards/components/Board.tsx") ?? ""
    expect(cantWrite).toEqual([])
    expect(page).toContain(`stock.filter((product: Product) => product.name === looking)[0]`)
    expect(page).not.toMatch(/async \(product/)
    expect(page).toContain(`[...wanted]`)
    expect(page).toContain(`wanted.toLocaleUpperCase()`)
    expect(page).toContain(`await new Promise((resolve) => setTimeout(resolve, 50))`)
    expect(page).toContain(`window.alert("Shop\\n\\nClosing soon")`)
    expect(page).toContain(`window.alert("Closing")`)
    expect(page).not.toContain(`await window.alert`)
    expect(page).toContain(`shortDate(ends) === shortDate(new Date())`)
    expect(page).toContain(`function shortDate(`)
    expect([...files.values()].join("\n")).toContain(
      `\${sale.ends ? new Date(sale.ends).toLocaleString(undefined, { dateStyle: "long" }) : ""}`
    )
  })

  test("a loop that waits, alone in an `otherwise`:  a `for...of` in its block, nothing noted of a first try", () => {
    const { page, cantWrite } = shop(`a "shop page" is a thing
	its "goods" is a list of products
	its "busy" is yes or no
	to restock
		if its busy
			set its busy to no
		otherwise
			for product in its goods
				pause for 1 second
	to draw it
		<button onClick={restock}>Restock</button>
`)
    expect(cantWrite).toEqual([])
    expect(page).toContain("for (const product of goods) {")
  })

  test("things a read-only server sends with no id (I5):  none in their type;  a table's rows keyed by place", () => {
    const { files, cantWrite } = exported(
      `atlas is a web server at "https://atlas.example.com"

a "country" is a thing
	it is loaded from "/countries"
	its "name" is text

an "atlas page" is a thing
	its "countries" is every country
	to draw it
		for country in its countries
			<cell "Name">{its name}</cell>
		show them in: <table></table>
`,
      {
        profile: {
          ...SHOP_PROFILE,
          data: { ...SHOP_PROFILE.data, places: { "@acme/shop#atlas": { base: "/atlas" } } }
        }
      }
    )
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/types.ts")).toContain(`export type Country = {\n  name: string\n}`)
    expect(files.get("features/cards/pages/Atlas.tsx")).toContain(
      `getRowId={(country) => String((countries ?? []).indexOf(country))}`
    )
    expect(files.get("features/cards/api.ts")).toContain(`providesTags: [{ type: "Country", id: "LIST" }]`)
  })

  test("an attribute Spell UI's element list names as an alias (I6):  written as the attribute it stands for", () => {
    const elements = ReactElements.fromManifest(
      {
        schemaVersion: "2.1.0",
        modules: [
          {
            declarations: [
              { tagName: "ui-menu" },
              {
                tagName: "ui-item",
                attributes: [{ name: "selected", description: "Shown as picked.  Alias:  `active`" }]
              }
            ]
          }
        ]
      },
      "app"
    )
    const { files, warnings } = exported(
      `a "menu page" is a thing
	its "picked" is text
	to draw it
		<menu>
			<item active={its picked is "a"}>A</item>
		</menu>
`,
      { elements }
    )
    expect(warnings).toEqual([])
    expect(files.get("features/cards/pages/Menu.tsx")).toContain(`<UiItem selected={picked === "a"}>A</UiItem>`)
  })
})

/** A help desk's server:  its tickets under a number of their own, and the agents they're assigned to. */
const DESK = `desk is a web server at "https://desk.example.com"

an "agent" is a thing
	it is loaded from "/agents"
	its "name" is text
	its "team" is text

a "ticket" is a thing
	it is loaded from "/tickets"
	its "number" is text
	its "subject" is text
	its "priority" is text
	its "assignee id" is text
	its "opened at" is a date, stored as "opened_at"
	its id is its "number"
`

/** Who a ticket is assigned to:  the agent read by its id, with a popover and a picker it opens. */
const ASSIGNEE_VIEWS = `an "assignee chip" is a view
	its "agent id" is text
	its "compact" is yes or no
	its "assignee" is an agent, loaded by agent id
	its "picking" is yes or no
	its "label" is
		return its assignee's name or "Unassigned"
	to show the picker
		set its picking to yes
	to draw it
		<if its agent id is nothing>
			<text placeholder>Nobody</text>
		</if>
		<otherwise>
			<stack spacing="xs" style="max-width: 12rem">
				<popup position="top"><agent-picker agent-id={its agent id} /></popup>
				<if its compact is no><link onClick={show the picker}>{its label}</link></if>
				<if its compact><text font="typewriter" wrap="anywhere">{its label}</text></if>
				<if its picking><agent-picker agent-id={its agent id} /></if>
			</stack>
		</otherwise>

an "agent picker" is a view
	its "agent id" is text
	to draw it
		<button>Reassign</button>
`

/** The desk's queue:  a title, a line under it, and the first tickets with a subject, as a table. */
const QUEUE_PAGE = `Queue Screen is a page
	to draw it
		<stack spacing="lg">
			<header size="large">Open tickets</header>
			<text color="grey">Newest first, across every queue</text>
			<for ticket in the first 50 tickets where its subject is not nothing as="table">
				<cell "Ticket">{its number}</cell>
				<cell "Subject">{its subject}</cell>
				<cell "Priority">{its priority}</cell>
				<cell "Agent"><assignee-chip agent-id={its assignee id} /></cell>
				<cell "Opened">{its opened at}</cell>
				<empty><text color="grey">The queue is clear.</text></empty>
				<failed><text color="grey">Couldn't reach the help desk.</text></failed>
			</for>
		</stack>
`

/** Another page of the desk's, drawing what the desk's app has nothing for. */
const REPORTS_PAGE = `Reports Screen is a page
	to draw it
		<stack><rating value="4"/><report-card /></stack>

a "report card" is a view
	to draw it
		<text>Reports</text>
`

/**
 * An app with no Spell UI and parts of its own:  a type, a grid that hides columns, a screen's frame and title,
 * a date helper;  popovers and the agent picker left out for now.
 */
const DESK_PROFILE: OutputProfile = {
  ...NO_SPELL_UI,
  data: {
    ...SAMPLE_OUTPUT_PROFILE.data,
    idType: "string",
    places: { "@acme/shop#desk": { base: "/desk", listsIn: "results" } },
    types: { Ticket: { name: "TicketRow", from: "@/models/tickets", undeclared: ["opened_at"] } }
  },
  ui: {
    ...NO_SPELL_UI.ui,
    table: {
      component: "Grid",
      from: "@/shared/grid",
      table: {
        columns: "cols",
        rows: "data",
        rowId: "rowKey",
        loading: "busy",
        error: "problem",
        empty: "emptyText",
        shown: "initialColumns"
      }
    }
  },
  leftOut: { popup: "the desk has no popovers yet", "agent picker": "the picker isn't built" },
  layout: {
    ...SAMPLE_OUTPUT_PROFILE.layout,
    text: {
      ...SAMPLE_OUTPUT_PROFILE.layout.text,
      placeholder: "italic opacity-50",
      typewriter: "font-mono text-xs",
      anywhere: "break-all"
    },
    page: { tag: "section", className: "desk-screen", props: ['role="main"'] },
    pageHeader: {
      component: "ScreenTitle",
      from: "@/shared/layout",
      props: { title: "heading", description: "subheading" }
    }
  },
  helpers: { dateShown: { use: "shortDate", from: "@/shared/dates" } }
}

/** The desk, exported with `DESK_PROFILE`:  its queue page's file and the assignee chip's. */
function desk(options: Parameters<typeof exported>[1] = {}) {
  const result = exported(`${DESK}\n${ASSIGNEE_VIEWS}\n${QUEUE_PAGE}`, { profile: DESK_PROFILE, ...options })
  return {
    ...result,
    page: result.files.get("features/cards/pages/QueueScreen.tsx") ?? "",
    chip: result.files.get("features/cards/components/AssigneeChip.tsx") ?? "",
    api: result.files.get("features/cards/api.ts") ?? ""
  }
}

describe("ReactWriter, for an app with parts of its own and no Spell UI", () => {
  test("tags the profile leaves out (`leftOut`):  not drawn, said every time, and what only they used isn't written", () => {
    const { chip, files, cantWrite, warnings } = desk()
    expect(cantWrite).toEqual([])
    expect(warnings).toContain("<popup>, in view 'AssigneeChip', is left out:  the desk has no popovers yet")
    expect(warnings).toContain("<agent-picker>, in view 'AssigneeChip', is left out:  the picker isn't built")
    expect(warnings).toContain(
      "a <link> in view 'AssigneeChip' is drawn as its words alone:  its click only opens what's left out"
    )
    // no state `picking`, no handler setting it, no link, and no file for the view left out
    expect(chip).toBe(`import { useGetAgentQuery } from "../api"

export function AssigneeChip({ agentId, compact }: { agentId: string; compact?: boolean }) {
  const { data: assignee } = useGetAgentQuery(agentId, { skip: !agentId })

  const label = assignee?.name || "Unassigned"

  return (
    agentId === undefined ? (
      <p className="italic opacity-50">Nobody</p>
    ) : (
      <div className="flex flex-col gap-1">
        {!compact && label}
        {compact && <p className="font-mono text-xs break-all">{label}</p>}
      </div>
    )
  )
}
`)
    expect(files.has("features/cards/components/AgentPicker.tsx")).toBe(false)
    // without `leftOut`, the tag stops the export, as ever
    const { leftOut: _leftOut, ...strict } = DESK_PROFILE
    expect(desk({ profile: strict }).cantWrite.map((it) => it.what)).toContain("the tag <popup>")
  })

  test("a style of a tag's own is left out, and said", () => {
    expect(desk().warnings).toContain(
      `<stack style="max-width: 12rem">, in view 'AssigneeChip':  a style of its own is left out`
    )
  })

  test("a page's frame and title (`layout.page`, `layout.pageHeader`), and a table's states and shown columns", () => {
    const { page, cantWrite } = desk()
    expect(cantWrite).toEqual([])
    // named after what a row is
    expect(page).toContain(`const TICKET_COLUMN_IDS = ["Ticket", "Subject", "Priority", "Agent", "Opened"]`)
    expect(page).toContain(`    <section className="desk-screen gap-6" role="main">
      <ScreenTitle heading="Open tickets" subheading="Newest first, across every queue" />
      <Grid
        cols={[
          { id: "Ticket", header: "Ticket", cell: (ticket: TicketRow) => ticket.number },
          { id: "Subject", header: "Subject", cell: (ticket: TicketRow) => ticket.subject },
          { id: "Priority", header: "Priority", cell: (ticket: TicketRow) => ticket.priority },
          { id: "Agent", header: "Agent", cell: (ticket: TicketRow) => <AssigneeChip agentId={ticket.assigneeId} /> },
          { id: "Opened", header: "Opened", cell: (ticket: TicketRow) => shortDate(ticket.opened_at as string | undefined) }
        ]}
        data={ticketRows ?? []}
        initialColumns={TICKET_COLUMN_IDS}
        rowKey={(ticket) => ticket.number}
        problem={ticketRowsError ? "Couldn't reach the help desk." : undefined}
        emptyText="The queue is clear."
      />
    </section>`)
    expect(page).toContain(`import { ScreenTitle } from "@/shared/layout"`)
    expect(page).toContain(`import { shortDate } from "@/shared/dates"`)
  })

  test("a read looked through here (`the first 50 ... where`):  filtered in a memo, its test no async one, never cut", () => {
    const { page, warnings } = desk()
    expect(page).toContain(
      `const ticketRows = useMemo(() => allTicketRows?.filter((ticket: TicketRow) => ticket.subject !== undefined), [allTicketRows])`
    )
    // its place says nothing of how many it gives at a time:  every one it sends is shown, and said
    expect(page).not.toContain(".slice(")
    expect(warnings).toContain(
      "the first 50 tickets, in page 'QueueScreen':  the place 'desk' says nothing of how many it gives at a time, so every one it sends is shown"
    )
  })

  test("the first few, of a place that says how many it gives at a time:  that many asked of its server", () => {
    const paged = DESK.replace(
      `desk is a web server at "https://desk.example.com"\n`,
      `desk is a web server at "https://desk.example.com"\n\tits next page is asked for with "limit" and "offset"\n`
    )
    const result = exported(`${paged}\n${ASSIGNEE_VIEWS}\n${QUEUE_PAGE}`, { profile: DESK_PROFILE })
    const page = result.files.get("features/cards/pages/QueueScreen.tsx") ?? ""
    const api = result.files.get("features/cards/api.ts") ?? ""
    expect(result.cantWrite).toEqual([])
    expect(page).toContain(`useGetTicketRowsQuery({ limit: 50 })`)
    expect(page).not.toContain(".slice(")
    expect(api).toContain(`builder.query<TicketRow[], { limit: number }>({`)
    expect(api).toContain(`query: (params) => ({ url: "/desk/tickets", params }),`)
    expect(result.warnings.some((it) => it.startsWith("the first 50"))).toBe(false)
  })

  test("the app's habits for a table (`columnsType`, `ids`) and a page's name (`names.pages`)", () => {
    const habits: OutputProfile = {
      ...DESK_PROFILE,
      ui: {
        ...DESK_PROFILE.ui,
        table: {
          ...(DESK_PROFILE.ui.table as ComponentMap),
          table: {
            ...(DESK_PROFILE.ui.table as ComponentMap).table!,
            columnsType: { type: "GridColumn", from: "@/shared/grid" },
            ids: "snake"
          }
        }
      },
      names: { pages: { "Queue Screen": "Queue" } }
    }
    const { files, cantWrite } = desk({ profile: habits })
    expect(cantWrite).toEqual([])
    const page = files.get("features/cards/pages/Queue.tsx") ?? ""
    expect(page).toContain("export default function Queue() {")
    // a type beside code from one module:  one import line
    expect(page).toContain(`import { Grid, type GridColumn } from "@/shared/grid"`)
    expect(page).toContain(`const TICKET_COLUMN_IDS = ["ticket", "subject", "priority", "agent", "opened"]`)
    // the columns a memo after the derived values, named after what a row is, each cell typed by it
    expect(page).toContain(`  const ticketColumns = useMemo<GridColumn<TicketRow>[]>(() => [
    { id: "ticket", header: "Ticket", cell: (ticket) => ticket.number },
    { id: "subject", header: "Subject", cell: (ticket) => ticket.subject },
    { id: "priority", header: "Priority", cell: (ticket) => ticket.priority },
    { id: "agent", header: "Agent", cell: (ticket) => <AssigneeChip agentId={ticket.assigneeId} /> },
    { id: "opened", header: "Opened", cell: (ticket) => shortDate(ticket.opened_at as string | undefined) }
  ], [])`)
    expect(page).toContain(`        cols={ticketColumns}
        data={ticketRows ?? []}
        initialColumns={TICKET_COLUMN_IDS}`)
  })

  test("one of the app's own types (`data.types`):  imported by the app's name, never written, its id by its place's name", () => {
    const { page, api, files } = desk()
    expect(page).toContain(`import type { TicketRow } from "@/models/tickets"`)
    // a column's header word is no use of a type:  `Agent` isn't imported
    expect(page).not.toContain("import type { Agent }")
    expect(files.get("features/cards/types.ts")).toBe(`export type Agent = {
  name: string
  team: string
}
`)
    expect(api).toContain(`import type { TicketRow } from "@/models/tickets"
import type { Agent } from "./types"`)
    // the place's lists come wrapped (`listsIn`):  an endpoint written here answers the list
    expect(api).toContain(`    getTicketRows: builder.query<TicketRow[], void>({
      query: () => "/desk/tickets",
      transformResponse: (page: { results: TicketRow[] }) => page.results,
      providesTags: (result) => [
        { type: "TicketRow", id: "LIST" },
        ...(result ?? []).map((it) => ({ type: "TicketRow" as const, id: it.number }))
      ]
    })`)
  })

  test("one of the app's own hooks for a wrapped list:  the page reads the list off what it answers", () => {
    const { page, api } = desk({
      endpoints: [{ method: "GET", path: "/desk/tickets", hook: "useTicketRowsQuery", from: "@/services/api" }]
    })
    expect(page).toContain(`const { data: ticketRowsPage, error: ticketRowsError } = useTicketRowsQuery()`)
    expect(page).toContain(
      `const ticketRows = useMemo(() => ticketRowsPage?.results.filter((ticket: TicketRow) => ticket.subject !== undefined), [ticketRowsPage])`
    )
    expect(api).not.toContain("getTicketRows")
  })

  test("a thing loaded by an id handed in:  its by-id hook, skipped while there's no id", () => {
    expect(desk().chip).toContain(`const { data: assignee } = useGetAgentQuery(agentId, { skip: !agentId })`)
  })

  test("one page exported alone:  only what it draws is written, and only that can stop it", () => {
    const { scope, files } = parseSpellProject(
      [
        { path: "/Desk.api.spell", contents: DESK },
        { path: "/Assignees.spell", contents: ASSIGNEE_VIEWS },
        { path: "/Queue.spell", contents: QUEUE_PAGE },
        { path: "/Reports.spell", contents: REPORTS_PAGE }
      ],
      { projectPath: "@acme/shop" }
    )
    const known = files.map((file) => file.match?.AST)
    const given = { scope, profile: DESK_PROFILE, feature: "cards", elements: undefined }
    const one = ReactWriter.exportProject({ ...given, parts: known.slice(0, 3), known, imported: [known[0]] })
    expect(one.cantWrite).toEqual([])
    expect([...one.files.keys()].sort()).toEqual([
      "features/cards/api.ts",
      "features/cards/components/AssigneeChip.tsx",
      "features/cards/pages/QueueScreen.tsx",
      "features/cards/types.ts"
    ])
    // the whole project:  the other page too, and what stops it
    const whole = ReactWriter.exportProject({ ...given, parts: known })
    expect(whole.files.has("features/cards/pages/ReportsScreen.tsx")).toBe(true)
    expect(whole.cantWrite.map((it) => it.what)).toEqual(["the tag <rating>"])
    // the whole project, the file of a project it imports handed in too:  still its own whole, nothing more
    const beside = ReactWriter.exportProject({ ...given, parts: known, known, imported: [known[0]] })
    expect([...beside.files.keys()].filter((path) => path.includes("/pages/")).sort()).toEqual([
      "features/cards/pages/QueueScreen.tsx",
      "features/cards/pages/ReportsScreen.tsx"
    ])
    expect(beside.cantWrite.map((it) => it.what)).toEqual(["the tag <rating>"])
  })
})

/**
 * A desk whose server answers each list its own way:  its status one thing at its address, a team's load one thing
 * asked for by its team, an agent's workload at an address holding the agent's id, its tickets in "results" and its
 * agents a bare list.
 */
const LOADS = `desk is a web server at "https://desk.example.com"
	it writes names like "open_count"
	the desk status lives at "/status"

a "desk status" is a thing
	it lives in desk
	its "open" is a number

a "team load" is a thing
	it is loaded from "/load"
	its "team" is text
	its "waiting" is a number
	it is asked for by its team

an "agent" is a thing
	it is loaded from "/agents"
	its "name" is text
	its "team" is an agent team

an "agent team" is a thing
	its "lead name" is text

a "workload" is a thing
	it is loaded from "/agents/{id}/workload"
	its "open" is a number

Load Screen is a page
	its "wanted" is text
	its "agent id" is text
	its "workload" is the workload whose id is its agent id
	to draw it
		<stack>
			<for status in every desk status><text>{status's open}</text></for>
			<for load in every team load where its team is the wanted><text>{load's waiting}</text></for>
			<for agent in every agent><text>{agent's name}</text><text>{agent's team's lead name}</text></for>
			<text>{its workload's open}</text>
		</stack>
`

/** The desk's paths on the app's server:  its lists wrapped in "results", its agents a bare list. */
const LOADS_PROFILE: OutputProfile = {
  ...SAMPLE_OUTPUT_PROFILE,
  data: {
    ...SAMPLE_OUTPUT_PROFILE.data,
    idType: "string",
    places: {
      "@acme/shop#desk": {
        paths: {
          "/status": "/desk/status",
          "/load": "/desk/load",
          "/agents": { at: "/desk/agents", listsIn: false },
          "/agents/{id}/workload": "/desk/agents/{id}/workload"
        },
        listsIn: "results"
      }
    }
  }
}

describe("ReactWriter, for a server answering each list its own way", () => {
  const page = (result: ReactExport) => result.files.get("features/cards/pages/LoadScreen.tsx") ?? ""
  const api = (result: ReactExport) => result.files.get("features/cards/api.ts") ?? ""

  test("a path's own list wrapper (`{ at, listsIn }`):  a bare list read as it comes, the place's others unwrapped", () => {
    const result = exported(LOADS, { profile: LOADS_PROFILE })
    expect(result.cantWrite).toEqual([])
    expect(api(result)).toContain(`    getAgents: builder.query<Agent[], void>({
      query: () => "/desk/agents",
      providesTags: [{ type: "Agent", id: "LIST" }]
    })`)
  })

  test("one thing at its address, read as a list:  that thing, as a list of one", () => {
    expect(api(exported(LOADS, { profile: LOADS_PROFILE })))
      .toContain(`    getDeskStatuses: builder.query<DeskStatus[], void>({
      query: () => "/desk/status",
      transformResponse: (one: DeskStatus) => [one],`)
  })

  test("one thing asked for by a field:  asked with it, and it put in the thing, as the core reads it", () => {
    const result = exported(LOADS, { profile: LOADS_PROFILE })
    expect(api(result)).toContain(`    getTeamLoads: builder.query<TeamLoad[], { team: string }>({
      query: (params) => ({ url: "/desk/load", params }),
      transformResponse: (one: TeamLoad, _meta, asked) => [{ ...one, team: asked.team }],`)
    expect(page(result)).toContain("useGetTeamLoadsQuery({ team: wanted })")
  })

  test("a thing read by an id its address holds:  the id put there, not after it", () => {
    expect(api(exported(LOADS, { profile: LOADS_PROFILE })))
      .toContain(`    getWorkload: builder.query<Workload, string>({
      query: (id) => \`/desk/agents/\${id}/workload\`,`)
  })

  test("the app's own hooks:  the list read off a wrapper, or the one thing it answers;  one by an id its address holds", () => {
    const endpoints: ReactEndpoint[] = [
      { method: "GET", path: "/desk/status", hook: "useDeskStatusQuery", from: "@/services/api" },
      { method: "GET", path: "/desk/agents/{agentId}/workload", hook: "useWorkloadQuery", from: "@/services/api" }
    ]
    const result = exported(LOADS, { profile: LOADS_PROFILE, endpoints })
    expect(page(result)).toContain("const { data: deskStatusesPage } = useDeskStatusQuery()")
    expect(page(result)).toContain("const deskStatuses = deskStatusesPage ? [deskStatusesPage] : undefined")
    expect(page(result)).toContain("useWorkloadQuery(agentId")
    expect(api(result)).not.toContain("getDeskStatuses")
    expect(api(result)).not.toContain("getWorkload:")
  })

  test("one of the app's own types a field of another holds:  its fields by its server's names, though nothing writes it", () => {
    const types = {
      Agent: { name: "AgentRow", from: "@/models/desk" },
      AgentTeam: { name: "TeamRow", from: "@/models/desk" }
    }
    const profile = { ...LOADS_PROFILE, data: { ...LOADS_PROFILE.data, types } }
    const result = exported(LOADS, { profile })
    expect(result.cantWrite).toEqual([])
    expect(page(result)).toContain("{agent.team?.lead_name}")
    expect(result.files.get("features/cards/types.ts")).not.toContain("TeamRow")
  })
})

describe("ReactWriter.namesType():  a type a written file names", () => {
  test.each([
    ["a value's type", "const ticket: Ticket = first"],
    ["what a function answers", "const pick = (): Ticket => first"],
    ["after an arrow", "type Pick = (no: string) => Ticket"],
    ["after an equals", "type Tickets = Ticket[]"],
    ["first in a list", "const pair: [Ticket, Reply] = [first, reply]"],
    ["later in a list", "const pair: [Reply, Ticket] = [reply, first]"],
    ["after `satisfies`", 'const ticket = { number: "T-1" } satisfies Ticket'],
    ["after `as`", "const ticket = first as Ticket"],
    ["inside another type", "const open: Array<Ticket> = []"],
    ["one of two", "let ticket: Ticket | null"],
    ["a hook's", "const [ticket, setTicket] = useState<Ticket>()"],
    ["a column's cell", '{ id: "Subject", header: "Subject", cell: (it: Ticket) => it.subject }'],
    ["in what a template holds", "const said = `Ticket ${(first as Ticket).number}`"]
  ])("%s:  named", (_what, code) => {
    expect(ReactWriter.namesType(code, "Ticket")).toBe(true)
  })

  test.each([
    ["a double-quoted text", `{ id: "Ticket", header: "Ticket", cell: (it: Reply) => it.body }`],
    ["a single-quoted text", `const header = 'Your Ticket'`],
    ["a text with a quote in it", `const header = "the \\"Ticket\\" you opened"`],
    ["a template's words", "const header = `Ticket ${reply.body}`"],
    ["the words between two tags", `<th>Ticket</th>`],
    ["words over lines between two tags", `<p>\n  Each Ticket\n</p>`],
    ["an attribute's text", `<ScreenTitle heading="Ticket" />`],
    ["a longer word", "const open: Tickets = []; const it: OpenTicket = first"]
  ])("%s:  not named", (_what, code) => {
    expect(ReactWriter.namesType(code, "Ticket")).toBe(false)
  })

  test("in a text and used as a type:  named", () => {
    expect(ReactWriter.namesType(`{ header: "Ticket", cell: (it: Ticket) => it.subject }`, "Ticket")).toBe(true)
    expect(ReactWriter.namesType(`<th>Ticket</th>\n<td>{(row as Ticket).subject}</td>`, "Ticket")).toBe(true)
    expect(
      ReactWriter.namesType(
        `const said = 'Ticket'\nexport const pick = (replies: Reply[]) => replies as unknown as Ticket[]`,
        "Ticket"
      )
    ).toBe(true)
  })
})

/** A desk's triage page:  a tab bar, a select of queues, a click popover off a button, a dialog asking first. */
const TRIAGE_PAGE = `Triage Screen is a page
	its "tab" is text
	its "queue" is text
	its "queues" is a list of text
	its "asking" is yes or no
	to pick (chosen as text)
		set its queue to chosen
	to ask
		set its asking to yes
	to stop asking
		set its asking to no
	to draw it
		<stack spacing="md">
			<tabs name="tab" appearance="segmented" aria-label="Tickets">
				<tab label="Open" value="open" icon="inbox" />
				<tab label="Closed" value="closed" icon="check circle" />
			</tabs>
			<dropdown search value={its queue} placeholder="Pick a queue" aria-label="Queue" onUi-changed={pick the event's detail's value}>
				<item value="">Loading queues</item>
				<for queue in its queues>
					<item value={queue}>{queue}</item>
				</for>
			</dropdown>
			<button icon="close" appearance="basic" size="small">Columns</button>
			<popup open-on="click" position="bottom right">
				<text>Pick the columns</text>
			</popup>
			<button onClick={ask}>Close the queue</button>
			<modal visible={its asking} heading="Close the queue?" on-ui-closed={stop asking}>
				<description>Its tickets are kept.</description>
				<actions>
					<button appearance="basic" onClick={stop asking}>Cancel</button>
					<button color="red" onClick={stop asking}>Close it</button>
				</actions>
			</modal>
		</stack>
`

/** The triage page, exported with the sample profile, no Spell UI:  its file. */
function triage(contents = TRIAGE_PAGE, profile: OutputProfile = NO_SPELL_UI) {
  const result = exported(contents, { profile })
  return { ...result, page: result.files.get("features/cards/pages/TriageScreen.tsx") ?? "" }
}

describe("ReactWriter:  widgets of several parts (`holds`)", () => {
  test("tabs:  the widget, its list, a trigger for each tab, its icon then its words;  `name` the page's state", () => {
    const { page, cantWrite } = triage()
    expect(cantWrite).toEqual([])
    expect(page).toContain(`import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"`)
    expect(page).toContain(`import { CircleCheck, Inbox, X } from "lucide-react"`)
    expect(page).toContain(`      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Tickets">
          <TabsTrigger value="open">
            <Inbox aria-hidden />
            Open
          </TabsTrigger>
          <TabsTrigger value="closed">
            <CircleCheck aria-hidden />
            Closed
          </TabsTrigger>
        </TabsList>
      </Tabs>`)
  })

  test("a select:  its value and its change through `bind`, an item for each, a .map() round a <for>'s", () => {
    const { page, warnings } = triage()
    expect(page).toContain(`      <Select value={queue} onValueChange={(value) => handlePickChosen(value)}>
        <SelectTrigger aria-label="Queue">
          <SelectValue placeholder="Pick a queue" />
        </SelectTrigger>
        <SelectContent>
          {queues.map((queue) => <SelectItem key={queue} value={queue}>{queue}</SelectItem>)}
        </SelectContent>
      </Select>`)
    // what the app's parts can't take:  left out, and said
    // the select has a placeholder of its own:  the empty item's words are lost, and said
    expect(warnings).toContain(`<item value="">:  the app's SelectItem takes no empty value, so it's left out`)
    expect(warnings).toContain(`<dropdown search>:  none of the app's parts for it takes it, so it's left out`)
    expect(warnings).toContain(`<tabs appearance>:  none of the app's parts for it takes it, so it's left out`)
  })

  test("a select's item with no value:  its words are the placeholder, none given;  no note", () => {
    const { page, warnings } = triage(
      TRIAGE_PAGE.replace(' placeholder="Pick a queue"', "").replace("Loading queues", "Loading ...")
    )
    expect(page).toContain(`        <SelectTrigger aria-label="Queue">
          <SelectValue placeholder="Loading ..." />
        </SelectTrigger>`)
    expect(page).not.toContain("Loading queues")
    expect(warnings.filter((it) => it.includes("SelectItem"))).toEqual([])
  })

  test("a click popover (`popup[open-on=click]`):  the button before it its trigger, `with` as written, a value mapped", () => {
    const { page } = triage()
    expect(page).toContain(`      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm">
            <X aria-hidden />
            Columns
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end">
          <p>Pick the columns</p>
        </PopoverContent>
      </Popover>`)
    // the button is drawn once, inside the popover
    expect(page.match(/Columns/g)).toHaveLength(1)
  })

  test("a dialog:  open by its value, its close event's handler when it closes, header and footer when it has them", () => {
    const { page } = triage()
    expect(page).toContain(`      <Dialog open={asking} onOpenChange={(open) => { if (!open) handleStopAsking() }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close the queue?</DialogTitle>
            <DialogDescription>Its tickets are kept.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={handleStopAsking}>Cancel</Button>
            <Button variant="destructive" onClick={handleStopAsking}>Close it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>`)
    // a dialog with no heading, description or actions:  no header, no footer
    const { page: plain } = triage(
      `Triage Screen is a page
	its "asking" is yes or no
	to draw it
		<modal visible={its asking}>
			<content><text>The queue</text></content>
		</modal>
`
    )
    expect(plain).toContain(`<Dialog open={asking}>
      <DialogContent>
        <p>The queue</p>
      </DialogContent>
    </Dialog>`)
  })

  test("a dialog with no heading:  drawn as it is, and said, a screen reader having nothing to call it", () => {
    const said =
      "<modal>, in page 'TriageScreen':  it has no heading, so the part of the app's that holds one is left out, and a screen reader has nothing to call it;  give it a heading"
    const { warnings } = triage(
      `Triage Screen is a page
	its "asking" is yes or no
	to draw it
		<modal visible={its asking}>
			<content><text>The queue</text></content>
		</modal>
`
    )
    expect(warnings).toContain(said)
    // one with a heading, as an attribute or a <header>:  nothing said
    expect(triage().warnings).not.toContain(said)
    const { warnings: headed } = triage(
      `Triage Screen is a page
	its "asking" is yes or no
	to draw it
		<modal visible={its asking}>
			<header>The queue</header>
			<content><text>Its tickets</text></content>
		</modal>
`
    )
    expect(headed.some((it) => it.includes("has no heading"))).toBe(false)
  })

  test("a click popover opened by something that isn't a button:  drawn as it is, and said", () => {
    const { page, warnings } = triage(
      `Triage Screen is a page
	to draw it
		<stack>
			<label size="small">Urgent</label>
			<popup open-on="click" position="bottom left">
				<text>Answer within the hour</text>
			</popup>
		</stack>
`
    )
    expect(warnings).toContain(
      "<popup>, in page 'TriageScreen' opens from a <label>, not a button:  a keyboard can't open it;  make it a button"
    )
    expect(page).toContain("<PopoverTrigger asChild>")
    // the triage page's popover opens from a button:  nothing said
    expect(triage().warnings.some((it) => it.includes("not a button"))).toBe(false)
  })

  test("a style of its own (`layout.styles`):  the app's class for each declaration it names, the rest said", () => {
    const { page, warnings } = triage(
      `Triage Screen is a page
	to draw it
		<stack>
			<stack style="min-width: 0; Max-Width:100%">
				<text style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis">A long subject</text>
			</stack>
			<stack style="flex: 1; min-width: 0; outline: 1px dashed">
				<text>Its tickets</text>
			</stack>
		</stack>
`
    )
    expect(page).toContain(`<div className="flex flex-col min-w-0 max-w-full">`)
    expect(page).toContain(`<p className="whitespace-nowrap overflow-hidden text-ellipsis">A long subject</p>`)
    expect(page).toContain(`<div className="flex flex-col flex-1 min-w-0">`)
    // what it names no class for:  left out, and said
    expect(warnings).toEqual([
      `<stack style="outline: 1px dashed">, in page 'TriageScreen':  a style of its own is left out`
    ])
  })

  test("a key naming an attribute:  it draws the tags that say so, the plain key or `leftOut` the rest", () => {
    const hovered = `Triage Screen is a page
	to draw it
		<stack>
			<link link="https://desk.example.com">Desk</link>
			<popup position="bottom left"><text>The desk</text></popup>
		</stack>
`
    const leftOut = { ...NO_SPELL_UI, leftOut: { popup: "a hover card:  the desk has none yet" } }
    const { page, warnings } = triage(hovered, leftOut)
    expect(warnings).toContain("<popup>, in page 'TriageScreen', is left out:  a hover card:  the desk has none yet")
    expect(page).toContain(`        Desk
      </a>`)
    expect(page).not.toContain("Popover")
    // the click one is drawn, though the plain key is left out
    expect(triage(TRIAGE_PAGE, leftOut).page).toContain("<PopoverTrigger asChild>")
  })
})

describe("ReactWriter:  a read that fails, drawn", () => {
  /** The desk's queue, its failure an error message with the error's words and a button trying again. */
  const failing = () => {
    const queue = QUEUE_PAGE.replace(
      `<failed><text color="grey">Couldn't reach the help desk.</text></failed>`,
      `<failed>
					<message state="error" heading="Couldn't load tickets">
						<stack spacing="sm" align="start">
							<text>{the error}</text>
							<button size="small" appearance="basic" onClick={try again}>Retry</button>
						</stack>
					</message>
				</failed>`
    )
    const result = exported(`${DESK}\n${ASSIGNEE_VIEWS}\n${queue}`, { profile: DESK_PROFILE })
    return { ...result, page: result.files.get("features/cards/pages/QueueScreen.tsx") ?? "" }
  }

  test("a table's failure that's more than words:  drawn in place of the table, the error in words", () => {
    const { page, cantWrite } = failing()
    expect(cantWrite).toEqual([])
    expect(page).toContain(`      {ticketRowsError ? (
        <Alert
          title="Couldn't load tickets"
          description={errorMessage(ticketRowsError)}
          action={<Button size="sm" variant="outline" onClick={() => ticketRowsRefetch()}>Retry</Button>}
        />
      ) : (
        <Grid`)
    // the table's own box says nothing:  the failure is drawn instead of it
    expect(page).not.toContain("problem=")
    // its words, as a data hook's error is an object:  a function of the page's own, below it
    expect(page).toContain(`function errorMessage(error: unknown): string {
  if (typeof error === "string") return error`)
  })

  test("an error message (`message[state=error]`):  its words and button props (`childProps`);  another message as ever", () => {
    const { page } = triage(
      `Triage Screen is a page
	to draw it
		<stack>
			<message state="error" heading="Stuck">
				<stack spacing="sm"><text>The queue is stuck.</text><button size="small">Retry</button></stack>
			</message>
			<message state="warning" heading="Slow">The queue is slow.</message>
		</stack>
`,
      {
        ...NO_SPELL_UI,
        ui: { ...NO_SPELL_UI.ui, message: { component: "Note", from: "@/shared/note", props: { heading: "title" } } }
      }
    )
    expect(page).toContain(
      `<Alert title="Stuck" description="The queue is stuck." action={<Button size="sm">Retry</Button>} />`
    )
    expect(page).toContain(`<Note title="Slow">The queue is slow.</Note>`)
  })
})

/** A desk's site:  a ticket's page, by its number, with its part and its tab and view in the address;  the queue. */
const DESK_SITE = `desk app is a site
	it has a Queue Screen at "/queue", named "Queue"
	it has a Ticket Screen at "/tickets/:picked/:part?{?tab,shown}", named "Ticket"

Queue Screen is a page
	its "wanted" is text
	to open
		go to the Ticket Screen for its wanted with tab = "notes"
	to draw it
		<stack>
			<link link={the address of the Ticket Screen for its wanted}>Open it</link>
			<link link={"/tickets/" + its wanted}>Open it again</link>
			<link link="https://desk.example.com">The desk</link>
			<button onClick={open}>Open</button>
		</stack>

Ticket Screen is a page
	its "picked" is text
	its "part" is text
	its "tab" is text
	its "shown" is text
	when creating it
		set its tab to "open"
	to draw it
		<stack>
			<tabs name="tab" aria-label="Ticket">
				<tab label="Open" value="open" />
				<tab label="Notes" value="notes" />
			</tabs>
			<text>{its picked}</text>
		</stack>
`

/** The sample profile, no Spell UI, with the app's router:  its own link component. */
const ROUTED: OutputProfile = {
  ...NO_SPELL_UI,
  shell: { ...NO_SPELL_UI.shell, section: { title: "Work" } },
  routing: { adapter: "react-router", link: { component: "Link", name: "ScopedLink", from: "@/shared/links" } }
}

/** The desk's site exported with `profile`:  its two pages' files. */
function routed(profile: OutputProfile = ROUTED) {
  const result = exported(DESK_SITE, { profile })
  return {
    ...result,
    queue: result.files.get("features/cards/pages/QueueScreen.tsx") ?? "",
    ticket: result.files.get("features/cards/pages/TicketScreen.tsx") ?? ""
  }
}

describe("ReactWriter:  the app's router (`routing`)", () => {
  test("a link to a page:  the app's link, its address from the routes object;  another site's an <a>", () => {
    const { queue, cantWrite } = routed()
    expect(cantWrite).toEqual([])
    expect(queue).toContain(`import { ScopedLink as Link } from "@/shared/links"`)
    expect(queue).toContain(`import { ROUTES } from "@/app/routes"`)
    expect(queue).toContain(`      <Link
        className="text-primary underline-offset-4 hover:underline"
        to={\`\${ROUTES.work.ticketScreen}/\${encodeURIComponent(wanted)}\`}
      >`)
    // an address typed in the design, starting with "/":  as it is, in the app's link
    expect(queue).toContain(
      `<Link className="text-primary underline-offset-4 hover:underline" to={\`/tickets/\${wanted}\`}>`
    )
    expect(queue).toContain(`href="https://desk.example.com"`)
  })

  test("going to a page:  navigate(), its settings in its query;  `navigate` once, first", () => {
    const { queue } = routed()
    expect(queue).toContain(`import { useNavigate } from "react-router-dom"`)
    expect(queue).toContain(`export default function QueueScreen() {
  const navigate = useNavigate()
  const [wanted, setWanted] = useState("")

  function handleOpen() {
    navigate(\`\${ROUTES.work.ticketScreen}/\${encodeURIComponent(wanted)}?tab=notes\`)
  }`)
  })

  test("a page's values in its address:  its path's from useParams, its query's from useSearchParams", () => {
    const { ticket, routes } = routed()
    expect(ticket).toContain(`import { useParams, useSearchParams } from "react-router-dom"`)
    expect(ticket).toContain(`export default function TicketScreen() {
  const { picked = "", part = "" } = useParams<{ picked: string; part: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get("tab") ?? "open"
  const setTab = (next: string) =>
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current)
        if (next === "open") params.delete("tab")
        else params.set("tab", next)
        return params
      },
      { replace: true }
    )
  const shown = searchParams.get("shown") ?? ""
`)
    // a setter nothing calls isn't written
    expect(ticket).not.toContain("setShown")
    expect(ticket).toContain(`<Tabs value={tab} onValueChange={setTab}>`)
    // the router's line for it:  its route, then its values
    expect([...routes]).toEqual([["TicketScreen", "/:picked/:part?"]])
  })

  test('a query value changing as a step Back undoes (`query: "push"`);  the app\'s own address function (`paths`)', () => {
    const { ticket, queue } = routed({
      ...ROUTED,
      routing: {
        ...ROUTED.routing!,
        query: "push",
        paths: { "Ticket Screen": { use: "ticketPath", from: "@/app/routes" } }
      }
    })
    expect(ticket).toContain(`        return params
      }
    )`)
    expect(queue).toContain(`import { ticketPath } from "@/app/routes"`)
    expect(queue).toContain(`to={ticketPath(wanted)}`)
    expect(queue).toContain(`navigate(\`\${ticketPath(wanted)}?tab=notes\`)`)
  })

  test('addresses as text (`addresses: "literal"`);  without `routing`, `go to` stops the export, as ever', () => {
    const { queue } = routed({ ...ROUTED, routing: { ...ROUTED.routing!, addresses: "literal" } })
    expect(queue).toContain(`to={\`/tickets/\${encodeURIComponent(wanted)}\`}`)
    const { cantWrite } = routed(NO_SPELL_UI)
    expect(cantWrite.map((it) => it.what)).toContain("'showSitePart'")
  })
})

/**
 * A desk page type, and a workbench built on it:  panes side by side with a bar between, a tree in columns in the
 * first, the queue picked in the page type's state.
 */
const WORKBENCH_PAGE = `a "desk page" is a page
	its "queue" is text
	to pick (chosen as text)
		set its queue to chosen

Workbench Screen is a desk page
	its "wide" is yes or no
	its "notes shown" is yes or no
	its "sizes" is text
	to draw it
		<split-panel columns={"280px,*" if its wide else "200px,*"} resizable min-size="10%" on-ui-changed={set its sizes to the event's detail's sizes} class="h-full">
			<tree appearance="columns" label="Queues" path={its queue} on-ui-changed={pick the event's detail's value}>
				<tree-item value="open" label="Open" icon="inbox" />
				<tree-item value="closed" label="Closed"><text in="label">Shut</text></tree-item>
			</tree>
			<split-panel rows={its sizes or "*,120px"}>
				<text>Tickets</text>
				<text>Replies</text>
			</split-panel>
			<if its notes shown><text>Notes</text></if>
		</split-panel>
`

/** An app with panes of its own (`panes`), and a tree in columns. */
const PANES_PROFILE: OutputProfile = {
  ...NO_SPELL_UI,
  ui: {
    ...NO_SPELL_UI.ui,
    "split-panel": {
      component: "PaneGroup",
      from: "@/components/ui/panes",
      testStubs: { ResizeObserver: "vi.fn()" },
      panes: {
        pane: "Pane",
        bar: "PaneBar",
        when: "resizable",
        orientation: "direction",
        sizes: {
          columns: { prop: "defaultSize", orientation: "horizontal" },
          rows: { prop: "defaultSize", orientation: "vertical" }
        },
        props: { "min-size": "minSize" },
        keptIn: "storageKey",
        keeps: ["ui-changed"]
      }
    },
    "tree[appearance=columns]": {
      component: "ColumnTree",
      from: "@/shared/tree",
      props: { path: "path", label: "aria-label" },
      events: { "ui-changed": { prop: "onValueChange", parameter: "value" } }
    },
    "tree-item": {
      component: "ColumnTreeItem",
      from: "@/shared/tree",
      props: { value: "value", label: "label", icon: "icon" },
      slots: { label: "label" }
    }
  }
}

/** The workbench, exported with `PANES_PROFILE`:  its page's file. */
function workbench(contents = WORKBENCH_PAGE, profile: OutputProfile = PANES_PROFILE) {
  const result = exported(contents, { profile })
  return { ...result, page: result.files.get("features/cards/pages/WorkbenchScreen.tsx") ?? "" }
}

describe("ReactWriter:  widgets of panes (`panes`), and pages built on a page type", () => {
  test("a page built on a page type:  the page type's state and steps its own;  the page type no component", () => {
    const { page, files, cantWrite } = workbench()
    expect(cantWrite).toEqual([])
    expect([...files.keys()].filter((it) => /DeskPage/.test(it))).toEqual([])
    expect(page).toContain("const [queue, setQueue] = useState")
    expect(page).toMatch(/function handlePick\w*\(/)
  })

  test("panes:  each child a pane, a bar between when resizable, sizes a choice per pane, `panes.props` on each", () => {
    const { page } = workbench()
    expect(page).toContain(`import { Pane, PaneBar, PaneGroup } from "@/components/ui/panes"`)
    expect(page).toContain(`<PaneGroup direction="horizontal" className="h-full">`)
    expect(page).toContain(`<Pane defaultSize={wide ? "280px" : "200px"} minSize="10%">`)
    expect(page).toContain(`<PaneBar />`)
    // the second pane's size is `*`:  none
    expect(page).toContain(`<Pane minSize="10%">\n`)
  })

  test("panes:  an <if> with no <otherwise> a pane and its bar only while it holds", () => {
    const { page } = workbench()
    expect(page).toMatch(/\{notesShown && \(\n\s*<>\n\s*<PaneBar \/>\n\s*<Pane minSize="10%">/)
  })

  test("panes:  sizes kept elsewhere or a list, the list, kept under its name;  not resizable, no bars;  the event the panes keep left out, and said", () => {
    const { page, warnings } = workbench()
    // kept under the value's name (`keptIn`)
    expect(page).toContain(`<PaneGroup direction="vertical" storageKey="sizes">`)
    expect(page).toContain(`<Pane defaultSize="120px">`)
    expect(page.match(/<PaneBar \/>/g)).toHaveLength(2)
    expect(warnings).toContainEqual(
      expect.stringMatching(/^<split-panel on-ui-changed>.*left out, as the app's panes keep their sizes themselves$/)
    )
  })

  test("panes:  sizes known only as it runs, left out, and said", () => {
    const { page, warnings } = workbench(WORKBENCH_PAGE.replace(`{its sizes or "*,120px"}`, "{its sizes}"))
    expect(page).toContain(`<PaneGroup direction="vertical">`)
    expect(warnings).toContainEqual(
      expect.stringMatching(/^<split-panel>.*its sizes are known only as it runs, so they're left out$/)
    )
  })

  test("an event's parameter:  the event's detail's value read as it", () => {
    const { page } = workbench()
    expect(page).toMatch(
      /<ColumnTree aria-label="Queues" path=\{queue\} onValueChange=\{\(value\) => handlePick\w*\(value\)\}>/
    )
  })

  test("an icon into the prop the profile names for it;  a slot drawn instead of the attribute for the same prop", () => {
    const { page } = workbench()
    expect(page).toContain(`<ColumnTreeItem value="open" label="Open" icon={<Inbox aria-hidden />} />`)
    expect(page).toContain(`label={<span>Shut</span>}`)
    expect(page).not.toContain(`label="Closed"`)
  })

  test("a table's cells drawn in a loop:  refused, as the profile's table takes its columns as written", () => {
    const { cantWrite } = exported(
      `${DESK}
Columns Screen is a page
	its "picked" is a list of text
	to draw it
		<for ticket in the first 20 tickets as="table">
			<for column in its picked>
				<cell {column}>{column}</cell>
			</for>
		</for>
`,
      { profile: DESK_PROFILE }
    )
    expect(cantWrite.map((it) => it.what)).toContain("a table's cells drawn in a loop")
  })
})

/** A desk's site with its dialogs:  one drawing a view, one of no view of its own;  the queue showing them. */
const DESK_DIALOGS = `desk app is a site
	it has a Queue Screen at "/queue", named "Queue"
	it has a Keyboard Help dialog
	it has an About dialog

Queue Screen is a page
	to draw it
		<stack>
			<button onClick={show the Keyboard Help dialog}>Keys</button>
			<button onClick={show the About dialog}>About</button>
		</stack>

a "keyboard help" is a view
	to draw it
		<stack>
			<header>Keys</header>
			<text>N for a new ticket</text>
		</stack>
`

describe("ReactWriter:  the site's dialogs", () => {
  test("a dialog shown:  the page showing it holds whether it's open, and draws the profile's dialog round its view", () => {
    const { files, cantWrite, warnings } = exported(DESK_DIALOGS, { profile: NO_SPELL_UI })
    expect(cantWrite).toEqual([])
    const queue = files.get("features/cards/pages/QueueScreen.tsx") ?? ""
    expect(queue).toContain(`import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"`)
    expect(queue).toContain(`import { KeyboardHelp } from "../components/KeyboardHelp"`)
    expect(queue).toContain(`export default function QueueScreen() {
  const [keyboardHelpDialogOpen, setKeyboardHelpDialogOpen] = useState(false)
  const [aboutDialogOpen, setAboutDialogOpen] = useState(false)

  return (
    <div className="flex flex-col">
      <Button onClick={() => setKeyboardHelpDialogOpen(true)}>Keys</Button>
      <Button onClick={() => setAboutDialogOpen(true)}>About</Button>
      <Dialog open={keyboardHelpDialogOpen} onOpenChange={setKeyboardHelpDialogOpen}>
        <DialogContent>
          <KeyboardHelp />
        </DialogContent>
      </Dialog>
      <Dialog open={aboutDialogOpen} onOpenChange={setAboutDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>About dialog</DialogTitle>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  )
}`)
    // the view heads its dialog, as Spell's site draws it:  the app's title part left out, and said
    expect(warnings).toContain(
      "<modal>, in page 'QueueScreen', the Keyboard Help dialog:  it has no heading, so the part of the app's that holds one is left out, and a screen reader has nothing to call it;  give it a heading"
    )
  })

  test("a dialog closed from a view it draws:  noted, as the page showing it holds whether it's open", () => {
    const { cantWrite } = exported(
      DESK_DIALOGS.replace(
        "<text>N for a new ticket</text>",
        "<button onClick={close the Keyboard Help dialog}>Done</button>"
      ),
      { profile: NO_SPELL_UI }
    )
    expect(cantWrite.map((it) => it.what)).toEqual(["the Keyboard Help dialog, closed"])
  })
})

/** A view handed a page (`its "screen" is a ticket browser page`):  its form edits the page's values. */
const TICKET_SECTION_BAR = `a "ticket browser page" is a page
	its "section" is text
	its "note search" is text

a "ticket section bar" is a view
	its "screen" is a ticket browser page
	to draw it
		<form value={its screen}>
			<stack>
				<tabs name="section" aria-label="Ticket">
					<tab label="Open" value="open" />
					<tab label="Notes" value="notes" />
				</tabs>
				<if the screen's section is "notes">
					<input name="note search" placeholder="Search notes" />
				</if>
				<button onClick={set the screen's section to "open"}>Back</button>
			</stack>
		</form>
`

describe("ReactWriter:  a page handed to a view", () => {
  test("its form's controls show the page's values and change them by its setters;  a change, its setter", () => {
    const { files, cantWrite } = exported(TICKET_SECTION_BAR, { profile: NO_SPELL_UI })
    expect(cantWrite).toEqual([])
    const tabs = files.get("features/cards/components/TicketSectionBar.tsx") ?? ""
    // a prop, never a copy in the view's own state
    expect(tabs).toContain(`export function TicketSectionBar({ screen }: { screen: TicketBrowserPage }) {`)
    expect(tabs).not.toContain("useState")
    expect(tabs).toContain(`<Tabs value={screen.section} onValueChange={screen.setSection}>`)
    expect(tabs).toContain(`{screen.section === "notes" && <Input
          value={screen.noteSearch}
          onChange={(event) => screen.setNoteSearch(event.target.value)}
          placeholder="Search notes"
        />}`)
    expect(tabs).toContain(`          onClick={() => {
            screen.setSection("open")
          }}`)
  })
})

describe("ReactWriter:  a page handing itself to a view, and a view asking what it is", () => {
  test("`screen={it}` in a page:  its values, a setter for each, and its actions, by the names the view calls", () => {
    const { files, cantWrite } = exported(
      `${TICKET_SECTION_BAR}
Ticket Screen is a ticket browser page
	to clear it
		set its note search to ""
	to draw it
		<ticket-section-bar screen={it} />
`,
      { profile: NO_SPELL_UI }
    )
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/pages/TicketScreen.tsx")).toContain(
      "<TicketSectionBar screen={{ section, setSection, noteSearch, setNoteSearch, clear: handleClear }} />"
    )
  })

  test("`it is a <view>` in a view built on another:  known as each is written, its own component", () => {
    const { files, cantWrite } = exported(
      `a "ticket list" is a view
	its "label" is
		if it is a closed list
			return "Closed"
		if it is an open list
			return "Open"
		return "All"
	to draw it
		<text>{its label}</text>

a "closed list" is a ticket list
	its "page size" is a number

// built on the ticket list, with nothing of its own:  still its own component, as the list asks if it is one
an "open list" is a ticket list

a "desk page" is a thing
	to draw it
		<stack>
			<ticket-list />
			<closed-list page-size={5} />
			<open-list />
		</stack>
`,
      { profile: NO_SPELL_UI }
    )
    expect(cantWrite).toEqual([])
    expect(files.get("features/cards/components/TicketList.tsx")).toContain("if (false) return")
    expect(files.get("features/cards/components/ClosedList.tsx")).toContain("if (true) return")
    expect(files.get("features/cards/components/OpenList.tsx")).toContain(`if (false) return "Closed"`)
    expect(files.get("features/cards/components/OpenList.tsx")).toContain(`if (true) return "Open"`)
  })
})

/** A desk's summary page:  boxes, an id in code, icons, a table written out row by row, a note with its icon. */
const SUMMARY_PAGE = `a "queue badge" is a view
	its "icon" is text
	its "number" is text
	to draw it
		<stack direction="horizontal">
			<icon name={its icon} size="small" />
			<code copy>{its number}</code>
		</stack>

Summary Screen is a page
	its "kind" is text
	its "kinds" is a list of text
	its "wanted" is text
	to draw it
		<stack>
			<search name="wanted" icon="search" placeholder="Ticket number" />
			<queue-badge icon="inbox" number="Q-1" />
			<for kind in its kinds>
				<icon name={kind} />
			</for>
			<segment class="Flush">
				<code>ticket_no</code>
			</segment>
			<segment><text>Open queues</text></segment>
			<icon name="inbox" size="small" color="grey" />
			<icon name="close" aria-label="Closed" />
			<icon name={its kind} />
			<message state="warning" icon="close">The queue is slow.</message>
			<table>
				<row header>
					<cell columns="2">Queues</cell>
				</row>
				<for queue from 1 to 3>
					<row>
						<cell>Queue</cell>
						<cell>{queue}</cell>
					</row>
				</for>
			</table>
		</stack>
`

/** The sample profile, no Spell UI, with the desk's parts for boxes, code, notes and tables, and its icons' look. */
const SUMMARY_PROFILE: OutputProfile = {
  ...NO_SPELL_UI,
  ui: {
    ...NO_SPELL_UI.ui,
    segment: { component: "Box", from: "@/shared/box", holds: [{ component: "BoxBody", holds: ["rest"] }] },
    "segment[class=Flush]": { component: "Box", from: "@/shared/box", with: ['className="p-0"'], holds: ["rest"] },
    code: { component: "code", with: ['className="font-mono"'] },
    "code[copy=]": {
      component: "div",
      holds: [
        { component: "code", holds: ["rest"] },
        {
          component: "Button",
          from: "@/components/ui/button",
          with: ['aria-label="Copy"'],
          copies: { use: "copyText", from: "@/shared/clipboard" },
          holds: ["icon close"]
        }
      ]
    },
    search: {
      component: "div",
      with: ['className="relative"'],
      holds: [
        { component: "span", holds: ["attribute icon"] },
        {
          component: "Input",
          from: "@/components/ui/input",
          bind: { value: "value", onChange: "onChange", parameter: "event", read: "event.target.value" },
          props: { placeholder: "placeholder" }
        }
      ]
    },
    "message[state=warning]": {
      component: "Note",
      from: "@/shared/note",
      holds: ["attribute icon", { component: "NoteText", holds: ["rest"] }]
    },
    table: { ...(NO_SPELL_UI.ui.table as ComponentMap), rows: { component: "Table", from: "@/shared/table" } },
    "row[header=]": {
      component: "Row",
      from: "@/shared/table",
      holds: [{ component: "Head", each: "cell", props: { columns: "colSpan" }, holds: ["rest"] }]
    },
    row: {
      component: "Row",
      from: "@/shared/table",
      holds: [{ component: "Cell", each: "cell", holds: ["rest"] }]
    }
  },
  layout: {
    ...NO_SPELL_UI.layout,
    icon: { size: { small: "size-3", medium: "size-4" }, color: { grey: "text-muted" } }
  }
}

/** The summary page, exported with `profile`:  its file. */
function summary(profile: OutputProfile = SUMMARY_PROFILE) {
  const result = exported(SUMMARY_PAGE, { profile })
  return { ...result, page: result.files.get("features/cards/pages/SummaryScreen.tsx") ?? "" }
}

describe("ReactWriter:  Spell UI's tags as the app's own parts, with no Spell UI", () => {
  test("a key naming an attribute (`segment[class=Flush]`):  the attribute isn't written again", () => {
    const { page } = summary()
    expect(page).toContain(`      <Box className="p-0">
        <code className="font-mono">ticket_no</code>
      </Box>`)
    expect(page).not.toContain("Flush")
    expect(page).toContain(`      <Box>
        <BoxBody>
          <p>Open queues</p>
        </BoxBody>
      </Box>`)
  })

  test("an HTML element (`code`):  written as it is, never imported", () => {
    const { page } = summary()
    expect(page).toContain(`<code className="font-mono">ticket_no</code>`)
    expect(page).not.toMatch(/import .*\bcode\b/)
  })

  test("an <icon> (`layout.icon`):  the app's icon itself, its size and colour its classes;  a label kept", () => {
    const { page, cantWrite } = summary()
    expect(page).toContain(`import { Inbox, Search, X } from "lucide-react"`)
    expect(page).toContain(`      <Inbox className="size-3 text-muted" aria-hidden />`)
    // no size:  the medium one
    expect(page).toContain(`      <X className="size-4" aria-label="Closed" role="img" />`)
    // named by an item's value, in a loop:  not written, and said
    expect(cantWrite.map((it) => it.what)).toEqual(["an icon named by a value"])
  })

  test("an <icon> named by a value of its own:  looked up in the export's table of the profile's icons", () => {
    const { files, page } = summary()
    expect(files.get("features/cards/components/QueueBadge.tsx")).toContain(`import { ICONS } from "../lib/icons"

export function QueueBadge({ icon, number }: { icon: string; number: string }) {
  const Icon = ICONS[icon]

  return (
    <div className="flex">
      {Icon && <Icon className="size-3" aria-hidden />}`)
    // the page's own value too, above its drawing
    expect(page).toContain(`const KindIcon = ICONS[kind]`)
    expect(files.get("features/cards/lib/icons.ts"))
      .toBe(`import { CircleCheck, Inbox, Search, X, type LucideIcon } from "lucide-react"

/** The design's icons, by the names its data and views hand round, as the app's:  for an icon named by a value. */
export const ICONS: Record<string, LucideIcon> = {
  close: X,
  search: Search,
  inbox: Inbox,
  "check circle": CircleCheck
}
`)
  })

  test("a part copying its widget's words (`copies`), holding an icon of the profile's (`icon close`)", () => {
    expect(summary().files.get("features/cards/components/QueueBadge.tsx")).toContain(`      <div>
        <code>{number}</code>
        <Button onClick={() => void copyText(number)} aria-label="Copy">
          <X aria-hidden />
        </Button>
      </div>`)
  })

  test("a widget's value on one of its parts (`PartMap.bind`):  a search box's input, in its frame with its icon", () => {
    expect(summary().page).toContain(`      <div className="relative">
        <span>
          <Search className="size-4" aria-hidden />
        </span>
        <Input value={wanted} onChange={(event) => setWanted(event.target.value)} placeholder="Ticket number" />
      </div>`)
  })

  test("an icon a part holds (`attribute icon`):  at an <icon>'s medium size", () => {
    expect(summary().page).toContain(`      <Note>
        <X className="size-4" aria-hidden />
        <NoteText>The queue is slow.</NoteText>
      </Note>`)
  })

  test("a table written out row by row (`ui.table.rows`):  its rows and cells as `ui` says, a whole number a number", () => {
    const { page } = summary()
    expect(page).toContain(`      <Table>
        <Row>
          <Head colSpan={2}>Queues</Head>
        </Row>
        {getRange(1, 3).map((queue) => <Row key={queue}>
          <Cell>Queue</Cell>
          <Cell>{queue}</Cell>
        </Row>)}
      </Table>`)
    // with no entry for it, it stops the export:  the read's table can't draw it
    const { table, ...ui } = SUMMARY_PROFILE.ui
    const { rows: _rows, ...readsOnly } = table as ComponentMap
    expect(summary({ ...SUMMARY_PROFILE, ui: { ...ui, table: readsOnly } }).cantWrite.map((it) => it.what)).toContain(
      "the table written out row by row, in page 'SummaryScreen'"
    )
  })

  test("without `layout.icon`, an <icon> is drawn as `ui` says, as any tag:  none, so it stops the export", () => {
    const { icon: _icon, ...layout } = SUMMARY_PROFILE.layout
    const { cantWrite } = summary({ ...SUMMARY_PROFILE, layout })
    expect(cantWrite.map((it) => it.what)).toContain("the tag <icon>")
  })
})

describe("ReactWriter:  an icon named as a type", () => {
  test("a lucide icon named as one of the export's types (`Review`):  its other name, `ReviewIcon`", () => {
    const { page, cantWrite } = shop(
      `a "shop page" is a thing
	its "reviews" is every review
	to draw it
		<stack>
			<icon name="review" />
			<for review in its reviews>
				<text>{review's says}</text>
			</for>
		</stack>
`,
      {
        profile: {
          ...SHOP_PROFILE,
          spellUi: false,
          ui: {},
          icons: { review: "Review" },
          layout: { ...SHOP_PROFILE.layout, icon: { size: { medium: "size-4" } } }
        }
      }
    )
    expect(cantWrite).toEqual([])
    expect(page).toContain(`import { ReviewIcon } from "lucide-react"`)
    expect(page).toContain(`<ReviewIcon className="size-4" aria-hidden />`)
  })
})
