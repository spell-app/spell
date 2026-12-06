/**
 * `spell place update --form-only`:  a place's file moved into the form where each type carries its address,
 * asking no server, written only when every place compiles the same (epic `data` P67, Q147).
 */
import { describe, expect, test } from "vite-plus/test"

import { CHECK_ME, PlaceForm } from "spell/parser/spell/ingest/PlaceForm"

const SHOP = [
  'shop is a web server at "https://shop.test"',
  "\tcheck it every 30 seconds",
  '\torders live at "/orders"',
  "\t\tit gives up to 50 at a time",
  "\t// By hand:  the warehouse calls it release",
  '\tto release an order is at "/orders/{order_id}/release"',
  '\tto receipts an order is at "/orders/{order_id}/receipts"',
  '\tto items an order is at "/orders/{order_id}/items"',
  '\ta order\'s lines live at "/orders/{id}/lines"',
  "",
  'an "order" is a thing',
  "\tit lives in shop",
  '\tits "total" is a number',
  '\tits "lines" is a list of order lines',
  "",
  'an "order line" is a thing',
  "\tit lives in shop",
  '\tits "sku" is text',
  ""
].join("\n")

describe("spell place update --form-only (Q147)", () => {
  test("moves each line into its type's block, its `// By hand` note with it, and marks what to read", () => {
    const moved = PlaceForm.moved(SHOP, "Shop.api.spell", { receipts: "GET", items: "POST" })
    expect(moved.text).toBe(
      [
        'shop is a web server at "https://shop.test"',
        "\tcheck it every 30 seconds",
        "",
        'an "order" is a thing',
        '\tit is loaded from "/orders"',
        "\tit gives up to 50 at a time",
        '\tits "total" is a number',
        '\tits "lines" is a list of order lines',
        "\t// By hand:  the warehouse calls it release",
        '\tto release an order is at "/orders/{id}/release"',
        `\t${CHECK_ME}:  a read, named for its address's last word:  likely its receipts are loaded from "/orders/{id}/receipts"`,
        '\tto receipts an order is at "/orders/{id}/receipts"',
        `\t${CHECK_ME}:  named for its address's last word, not what it does:  give it a verb, to ... order`,
        '\tto items an order is at "/orders/{id}/items"',
        "",
        'an "order line" is a thing',
        '\tit is loaded from "/orders/{order\'s id}/lines"',
        '\tits "sku" is text',
        ""
      ].join("\n")
    )
    expect(moved.moved).toBe(5)
    expect(moved.checkMe).toHaveLength(2)
  })

  test("marks a write whose line sends another method than its description says, with the line likely meant", () => {
    const text = [
      'an "order" is a thing',
      '\tto release an order is at "/orders/{id}/release"',
      '\tto cancel an order, patch to "/orders/{id}/cancel"'
    ].join("\n")
    const { text: marked, checkMe } = PlaceForm.marked(text, { release: "PATCH", cancel: "PATCH" })
    expect(marked.split("\n")).toEqual([
      'an "order" is a thing',
      `\t${CHECK_ME}:  its description says PATCH, but this line sends a POST:  likely to release an order, patch to "/orders/{id}/release"`,
      '\tto release an order is at "/orders/{id}/release"',
      '\tto cancel an order, patch to "/orders/{id}/cancel"'
    ])
    expect(checkMe).toHaveLength(1)
  })

  test("a file in the new form already is left as it is", () => {
    const { text } = PlaceForm.moved(SHOP, "Shop.api.spell")
    const again = PlaceForm.moved(text, "Shop.api.spell")
    expect(again.text).toBe(text)
    expect(again.moved).toBe(0)
  })

  test("its places compare as plain data, whatever order their lines came in", () => {
    const one =
      'core.place(new Shop(), {\n  name: "shop",\n  collections: { orders: { at: "/o", fields: { id: "n" } } }\n})'
    const other =
      'core.place(new Shop(), {\n  collections: { orders: { fields: { id: "n" }, at: "/o" } },\n  name: "shop"\n})'
    expect(PlaceForm.placesIn(one)).toEqual(PlaceForm.placesIn(other))
  })
})
