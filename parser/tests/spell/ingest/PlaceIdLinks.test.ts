/**
 * The links loaded by an id a type's lines write beside each id property (epic `data-explorer` P7):  `idLinksOf()`.
 * - From a lab's API, cut down:  jobs, job sessions and traversals (both of whose ids are `session_id`), registry
 *   assets and placements (both `asset_id`), measurements.
 */
import { describe, expect, test } from "vite-plus/test"

import type { CollectionDescription, FieldDescription } from "spell/parser/spell/ingest/ingest.types"
import { idLinksOf } from "spell/parser/spell/ingest/PlaceIdLinks"

/** A collection of `type` at `at`, its id `idField`, holding `fields` (each text, unless said). */
function collection(
  type: string,
  at: string,
  idField: string | undefined,
  fields: Record<string, Partial<FieldDescription>> = {},
  more: Partial<CollectionDescription> = {}
): CollectionDescription {
  const described = Object.fromEntries(
    Object.entries(fields).map(([name, about]) => [name, { words: name.replace(/_/g, " "), type: "text", ...about }])
  ) as Record<string, FieldDescription>
  return { type, at, ...(idField && { idField }), fields: described, ...more } as CollectionDescription
}

const COLLECTIONS: Record<string, CollectionDescription> = {
  jobs: collection("job", "/api/jobs", "job_id", { name: {}, session_id: {}, parent_job_id: {} }),
  job_sessions: collection("job session", "/api/job-sessions", "session_id"),
  traversals: collection("traversal", "/api/traversals", "session_id"),
  registry_assets: collection("registry asset", "/api/registry/assets", "asset_id"),
  placements: collection("placement", "/api/placements", "asset_id"),
  public_assets: collection("public asset", "/api/public/assets", "asset_tag", { asset_id: {} }),
  catalog_rules: collection("catalog rule", "/api/catalog", "key"),
  job_edges: collection("job edge", "/api/job-edges", "edge_id", {
    origin_job_id: { words: "origin job id" },
    dest_job_id: { words: "destination job id" }
  }),
  measurements: collection(
    "measurement",
    "/api/measurements",
    "measurement_id",
    {
      measurement_id: {},
      job_id: {},
      asset_id: {},
      collection_id: {},
      entity_kind: {},
      entity_id: {},
      owner_id: {},
      size: { type: "number" }
    },
    { asksFrom: { owner_id: "/api/registry/assets", asset_id: "/api/public/assets" } }
  )
}

/** The links `name`'s lines write, by id field:  `{ job_id: "job => jobs" }`. */
function linksOf(name: string, collections = COLLECTIONS): Record<string, string> {
  const links = idLinksOf(collections[name]!, collections, (field) => field !== collections[name]!.idField)
  return Object.fromEntries(
    [...links].map(([field, { words, target, isList }]) => [field, `${words} => ${target}${isList ? " (list)" : ""}`])
  )
}

describe("idLinksOf()", () => {
  test("a field named as a collection's id links there, named for what it links to;  the id property stays", () => {
    const links = linksOf("measurements")
    expect(links.job_id).toBe("job => jobs")
    // no collection's id is named `collection_id`;  `size` holds no id
    expect(links.collection_id).toBeUndefined()
    expect(links.size).toBeUndefined()
  })

  test("two collections claim the id's name:  the closest name wins", () => {
    // a job session's and a traversal's ids are both `session_id`:  a job's `session id` is its job session's
    expect(linksOf("jobs").session_id).toBe("session => job_sessions")
    // a registry asset's and a placement's are both `asset_id`:  `asset` is in the registry asset's name
    expect(linksOf("measurements").asset_id).toBe("asset => registry_assets")
  })

  test("two names just as close:  no link, never a coin toss", () => {
    const tied = {
      ...COLLECTIONS,
      traversals: collection("session traversal", "/api/traversals", "session_id"),
      job_sessions: collection("session run", "/api/job-sessions", "session_id")
    }
    expect(linksOf("jobs", tied).session_id).toBeUndefined()
  })

  test("a name ending in a collection's id links there too:  `origin_job_id`, `dest_job_id`", () => {
    expect(linksOf("job_edges")).toEqual({
      origin_job_id: "origin job => jobs",
      dest_job_id: "destination job => jobs"
    })
    // a job's parent is a job
    expect(linksOf("jobs").parent_job_id).toBe("parent job => jobs")
  })

  test("the link's words a collection's own type:  that one wins over the end of the name, or there's no link", () => {
    const collections = {
      ...COLLECTIONS,
      items: collection("item", "/api/items", "item_id"),
      order_items: collection("order item", "/api/order-items", "line_id"),
      parcels: collection("parcel", "/api/parcels", "parcel_id"),
      shipments: collection("shipment", "/api/shipments", "shipment_id", { order_item_id: {}, parcel_item_id: {} })
    }
    // an order item's id is `line_id`:  `order_item_id` ends in an item's id, but isn't one;  no link, not the item
    // `parcel_item_id` names no type:  the end of its name still says it's an item's
    expect(linksOf("shipments", collections)).toEqual({ parcel_item_id: "parcel item => items" })
    // its id named as the words say:  linked there, though another collection's id ends the name too
    const named = { ...collections, order_items: collection("order item", "/api/order-items", "order_item_id") }
    expect(linksOf("shipments", named).order_item_id).toBe("order item => order_items")
  })

  test("a reference whose kind changes row by row gets no link:  `entity_kind` beside `entity_id`", () => {
    expect(linksOf("measurements").entity_id).toBeUndefined()
  })

  test("a bare id name (`key`, `guid`) says nothing of what it's of:  no link by its name", () => {
    const collections = {
      ...COLLECTIONS,
      notes: collection("note", "/api/notes", "note_id", { catalog_key: {}, key: {} })
    }
    expect(linksOf("notes", collections)).toEqual({})
  })

  test("the collection a filter's values come from, when nothing's named so", () => {
    // `owner_id` is asked for from the registry assets, whose ids are `asset_id`
    expect(linksOf("measurements").owner_id).toBe("owner => registry_assets")
  })

  test("not when that collection's things hold the field themselves, apart from their id", () => {
    // a public asset's `asset_id` is a field of its own, its id its tag:  the name's hint wins anyway
    const onlyPublic: Record<string, CollectionDescription> = {
      ...COLLECTIONS,
      registry_assets: { ...COLLECTIONS.registry_assets!, leftOut: "no" },
      placements: { ...COLLECTIONS.placements!, leftOut: "no" }
    }
    expect(linksOf("measurements", onlyPublic).asset_id).toBeUndefined()
  })

  test("an id a read found loads its thing itself (`loads`, epic `data` P54):  no link beside it", () => {
    const collections = {
      ...COLLECTIONS,
      authors: collection("author", "/authors/{name}.json", "key", {}, { samples: ["OL1A"] }),
      books: collection("book", "/search.json", "key", {
        author_key: { words: "author keys", type: "list of text", loads: { words: "authors", collection: "authors" } }
      })
    }
    expect(linksOf("books", collections)).toEqual({})
  })

  test("a link's words another field has already:  no link, and nothing renamed", () => {
    const collections = {
      ...COLLECTIONS,
      runs: collection("run", "/api/runs", "run_id", { job_id: {}, job: {} })
    }
    expect(linksOf("runs", collections)).toEqual({})
  })
})
