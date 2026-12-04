/**
 * A server's actions, as `spell place ingest` and `update` write them in their type's own block (epic `data` P67):
 * each with its web method (Q156), and one named only by its address's last word marked `// CHECK ME`.
 */
import { describe, expect, it } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { spellPartsFor, spellTextOf } from "spell/parser/spell/ingest/PlaceSpell"
import type { OperationDescription, PlaceDescription } from "spell/parser/spell/ingest/ingest.types"
import { parseSpellProject } from "spell/parser/spell/test"

// the language loads first:  `PlaceSpell` reads its rules as it loads
void SP

/** A web server whose one list, `orders`, offers `operations`. */
function shopWith(operations: Record<string, OperationDescription>): PlaceDescription {
  return {
    about: { name: "shop", kind: "web server", address: "https://shop.test" },
    canDo: {},
    collections: {
      orders: {
        type: "order",
        at: "/orders",
        rowsSeen: 0,
        paging: "none",
        operations,
        fields: { total: { words: "total", type: "number" } }
      }
    },
    notes: [],
    spell: []
  } as unknown as PlaceDescription
}

describe("an order's actions, in its block", () => {
  const text = spellTextOf(
    spellPartsFor(
      shopWith({
        extend: { method: "POST", at: "/orders/{order_id}/extend" },
        rename: { method: "PATCH", at: "/orders/{order_id}/name" },
        receipts: { method: "GET", at: "/orders/{order_id}/receipts" },
        items: { method: "POST", at: "/orders/{order_id}/items" }
      })
    )
  )

  it("each with its web method, its thing's brace `{id}`", () => {
    expect(text).toContain('\tto extend an order is at "/orders/{id}/extend"')
    expect(text).toContain('\tto rename an order, patch to "/orders/{id}/name"')
  })

  it("a read named for its address's last word:  its type's own line, marked // CHECK ME", () => {
    expect(text).toContain(
      `\t// CHECK ME:  a read, named for its address's last word:  its type's own line now\n\tits receipts are loaded from "/orders/{id}/receipts"`
    )
  })

  it("a write named for its address's last word, a plural:  a verb chosen for it, marked // CHECK ME", () => {
    expect(text).toContain(
      `\t// CHECK ME:  named for its address's last word:  a verb chosen for it\n\tto add items to an order is at "/orders/{id}/items"`
    )
  })

  it("compiles clean", () => {
    const { files } = parseSpellProject([{ path: "/Shop.api.spell", contents: text }])
    expect(files[0]!.errors).toEqual([])
  })
})
