import { P } from "spell/parser/parser"
import { oneOfWords } from "spell/parser/core/schemaWords"
import { ROWS_FIELDS, rowsFieldIn, type ListKind } from "spell/places/wrappedRows"

import type {
  CollectionLook,
  FieldDescription,
  FieldKind,
  ListTakes,
  ListUnderSeen,
  OperationDescription,
  PagesWith,
  PlaceLook
} from "./ingest.types"
import { oneNamedBy, wordsFor, yesOrNoWords } from "./PlaceShape"

/** How deep it reads objects inside objects:  as deep as a look at rows reads (`PlaceShape`'s). */
const DEEPEST_INSIDE = 3

/** The methods that write, and the write each is on a collection's own address. */
const WRITE_METHODS = ["post", "put", "patch", "delete"] as const

/** A local reference's start:  `#/components/schemas/Tenant`. */
const LOCAL_REF = /^#\//

/** A path with a brace in it:  a thing by its id. */
const HAS_BRACE = /\{[^{}/]+\}/

/**
 * A path a `GET` makes a token at, or signs in or out at, by its last word:  never read, as it does something
 * (`/api/auth/token`, `/login`, `/oauth/authorize`).
 */
export const MAKES_A_TOKEN = /\/(?:tokens?|log-?in|log-?out|sign-?in|sign-?out|refresh|authorize)\/*$/i

/** What a list's question saying how many is called, when it pages by offset:  FastAPI's `limit`. */
const LIMIT_NAMES = /^(limit|page_?size|per_?page|size|take|top|max_?results)$/i

/** What a list's question saying where from is called, when it pages by offset:  `offset`, FastAPI's `skip`. */
const OFFSET_NAMES = /^(offset|skip|start)$/i

/** What a search's question is called:  `q`, `query`, `search`. */
const SEARCH_NAMES = /^(q|query|search|term|keywords?|text)$/i

/** What a list's question naming its order is called:  `order_by`, `sort`. */
const ORDER_NAMES = /^(order_?by|order|sort_?by|sort|ordering)$/i

/** The kinds a filter's question may ask, one value of:  never a list. */
const ONE_VALUE_KINDS: ReadonlySet<string> = new Set(["string", "integer", "number", "boolean"])

/** Why an object that's a map by name is left out:  `custom_fields`. */
const MAP_BY_NAME = "Its schema says it's a map by name, each key its own:  read it by hand, a type of its own."

/** Why something too far inside others is left out. */
const TOO_DEEP = "It's too far inside others:  read it by hand, a type of its own."

/** Why a field that may hold one of several kinds is left out:  `anyOf: [{ type: "integer" }, { type: "string" }]`. */
const SEVERAL_KINDS = "Its schema says it holds one of several kinds:  read it by hand, a type of its own."

/****************
 * ### `PlaceSpec`
 * An OpenAPI description, read whole as a look at a place (epic `data` P49, J250, J253):
 * every path, method, parameter, request body and response, each `$ref` resolved.
 *
 * ```ts
 * const look = new PlaceSpec(document, "https://demo.netbox.dev/api/schema/").lookAt("https://demo.netbox.dev")
 * look.collections[0]  // => { name: "tenants", at: "/api/tenancy/tenants/", fields: { name: { words: "name", type: "text", isRequired: true, ... } }, rows: [] }
 * ```
 *
 * - A look like any other (`PlaceLook`):  `describeLook()` and everything after it stay as they are.
 *   Its collections carry their fields from the schemas, so they read no rows.
 * - A collection is a path its `GET` answers a list at, with no braces;  its thing by id is that path with one
 *   (`/tenants/{id}/`).
 * - What can be done to one:  `add` (a `POST` to its own address), `change` (`PUT` or `PATCH` by id), `delete`, and each
 *   action route under a thing by id, by its last word (`/background-tasks/{id}/enqueue/` is `enqueue`).
 * - ONE thing under each of a collection's things, a `GET` answering one object (`/instances/{id}/snapshot`):
 *   a collection of its own, by its last word too, read as part of its owner
 *   (`recordsUnder()`).
 * - A reference into another file or address is named in the notes, and its field left untyped:  only local ones are
 *   followed, by a small reader of its own (no dependency).
 * - 3.0's and 3.1's ways to say a field may hold nothing read the same (epic `data` I109):
 *   `nullable: true`, `type: ["string", "null"]`, and FastAPI's `anyOf: [{ $ref }, { type: "null" }]`
 *   are each the one kind, never required.
 * - What FastAPI services say, in a place's existing words (epic `data` I140, P56):
 *   - a list taking `limit` and `offset` pages by offset, `its next page is asked for with "limit" and "offset"`,
 *     up to its limit's `maximum` at a time;  the way most lists do it is the place's, and a list that pages its own
 *     way keeps its own (`pagesWith`), said one step in under its `live at` line
 *   - a list needing its `q` is searched only, `searches are searched at "/api/search"`
 *   - a list needing another question is asked for by it, `runs are asked for by their team`, as Open-Meteo's
 *     forecasts are:  its example is what a verify asks with
 *   - a list under each thing, `/jobs/{job_id}/steps`, is a collection read from there, `a job's steps live at "..."`;
 *     an action on one of those, `/jobs/{job_id}/steps/{step_id}/retry`, is its type's action
 * - Plain data:  it reads nothing, so a test hands it a saved description.
 ****************/
export class PlaceSpec {
  /** The description. */
  readonly document: OpenApiDocument
  /** Where it was read from. */
  readonly at: string
  /** What reading it had to say. */
  private readonly notes: string[] = []

  constructor(document: OpenApiDocument, at: string) {
    this.document = document
    this.at = at
  }

  /** Is this an OpenAPI description, 3.0 or 3.1?  Swagger 2 isn't read yet. */
  static isOne(value: unknown): value is OpenApiDocument {
    const openapi = (value as OpenApiDocument | undefined)?.openapi
    return typeof openapi === "string" && /^3\./.test(openapi)
  }

  /**
   * The place at `address`, as its description says it.
   * - `address`'s own path is taken off each path under it:  `https://acme.test/api` and `/api/jobs/` is `/jobs/`.
   */
  lookAt(address: string): PlaceLook {
    const place = address.replace(/\/+$/, "")
    const prefix = new URL(place.replace(/^file:/, "http:")).pathname.replace(/\/+$/, "")
    const paths = this.document.paths ?? {}
    const collections: CollectionLook[] = []
    const specPaths = new Map<CollectionLook, string>()
    const paged: PagesWith[] = []
    for (const [path, item] of Object.entries(paths)) {
      if (HAS_BRACE.test(path) || !item?.get) continue
      // a `GET` that makes a token, or signs in or out, is something done, never read
      if (MAKES_A_TOKEN.test(path)) {
        this.notes.push(`Left out "${path}":  a GET there makes a token, or signs in or out, so it's never read.`)
        continue
      }
      // the server's own front page, `/`:  no word names a list there
      if (!lastWordOf(path)) {
        this.notes.push(`Left out "${path}":  the server's own address, which names no list.`)
        continue
      }
      // no list in its answer's schema, but things by id under it, or an answer it says nothing of (`{}`):
      // a collection all the same, untyped till a read fills it
      const untyped = hasThingsUnder(path, paths) || this.isUndescribed(item.get)
      // or ONE thing, not a list:  its status, or an object holding several lists
      const one = untyped ? undefined : this.oneThingOf(path, item.get)
      const rows = this.rowsOf(item.get) ?? one ?? (untyped ? { item: {} } : undefined)
      if (!rows) continue
      const at = underPlace(path, prefix)
      const search = this.searchOf(item.get)
      const askedBy = this.askedByOf(path, item.get, search?.param)
      const pages = search || one ? undefined : this.offsetPagingOf(item.get, rows.answer)
      if (pages) paged.push(pages)
      const fields = this.withAskedFields(this.fieldsOf(rows.item, rows.schemaAt ?? path), item.get, askedBy, path)
      const takes = one || search ? undefined : this.listTakesOf(path, item.get, fields, askedBy, pages)
      const oneAt = one ? undefined : oneAtOf(path, at, paths)
      // its id, as its read by id names it:  `/types/{type_id}` is read by its `type_id`
      const byId = oneAt && /\{([^{}/]+)\}/.exec(oneAt)?.[1]
      const collection: CollectionLook = {
        name: lastWordOf(path),
        at,
        rows: [],
        paging: rows.nextAt ? "next field" : "none",
        pagesRead: 0,
        hasMore: false,
        ...(rows.rowsAt !== undefined && { rowsAt: rows.rowsAt }),
        ...(rows.nextAt !== undefined && { nextAt: rows.nextAt }),
        ...(!one && this.takesLimit(item) && { takesLimit: true }),
        ...(pages && { pagesWith: pages }),
        ...(takes && { takes }),
        ...(one && { isOne: true }),
        ...(askedBy && { askedBy }),
        ...(rows.schemaAt !== undefined && { schemaAt: rows.schemaAt }),
        ...(item.get.tags?.[0] !== undefined && { tag: item.get.tags[0] }),
        // a search needing its question:  `searches are searched at "/api/search"`, never read as a plain list
        ...(search && {
          searchedOnly: true,
          searchedBy: { param: search.param, field: "", searchesEverything: true },
          ...(search.example !== undefined && { searchedFor: search.example })
        }),
        idAt: byId && byId in fields ? byId : "id",
        ...(oneAt !== undefined && { oneAt }),
        fields,
        operations: this.operationsOf(path, at, paths)
      }
      collections.push(collection)
      specPaths.set(collection, path)
    }
    this.notePlacesAsked(specPaths)
    const pagesWith = pagesWithOf(paged)
    const records = this.recordsUnder(paths, prefix, specPaths)
    collections.push(...records.map(({ record }) => record))
    this.actionsDeeper(paths, prefix, records)
    nameApart(collections)
    for (const collection of collections) {
      if (!(collection.idAt! in (collection.fields ?? {}))) delete collection.idAt
    }
    return {
      address: place,
      collections,
      headers: {},
      docs: this.summary(collections),
      writesOffered: [...new Set(collections.flatMap(({ operations }) => Object.keys(operations ?? {})))],
      ...(records.length && {
        listsUnder: records.map(({ owner, record, isOne }): ListUnderSeen => ({
          owner: owner.name,
          list: record.name,
          at: record.at,
          ...(isOne && { isOne })
        }))
      }),
      docsAt: this.at,
      specAt: this.at,
      ...(this.document.info?.version && {
        version: { says: this.document.info.version, where: "its OpenAPI description" }
      }),
      // every list that pages by offset, the way most do:  `its next page is asked for with "limit" and "offset"`
      ...(pagesWith && { serverTakes: { pagesWith } }),
      notes: [...new Set(this.notes)]
    }
  }

  ////////////////
  // ## Lists
  ////////////////

  /** Where a `GET`'s list is:  its rows' schema, and where they are in a wrapped answer.  `undefined` for no list. */
  private rowsOf(operation: OpenApiOperation): ListAt | undefined {
    const answer = this.resolved(this.answerOf(operation))
    if (!answer) return undefined
    if (answer.type === "array" && answer.items) return { item: answer.items, answer, ...this.itemAt(answer.items) }
    const properties = answer.properties ?? {}
    const rowsAt = rowsFieldIn(properties, (each) => this.listKindOf(each))
    const items = rowsAt === undefined ? undefined : this.resolved(properties[rowsAt])?.items
    if (rowsAt === undefined || !items) return undefined
    return {
      item: items,
      answer,
      rowsAt,
      ...("next" in properties && { nextAt: "next" }),
      ...this.itemAt(items)
    }
  }

  /**
   * Does its description say nothing of what a `GET` answers:  a schema of `{}`, or only its title?
   * - So it's kept, a list with no fields yet, for `spell place verify` to fill from what it reads.
   */
  private isUndescribed(operation: OpenApiOperation): boolean {
    const answer = this.answerOf(operation)
    return !!answer && Object.keys(answer).every((key) => key === "title" || key === "description")
  }

  /** Where an item's schema is, when it's a reference:  `{ schemaAt: "#/components/schemas/Tenant" }`. */
  private itemAt(item: Schema): { schemaAt?: string } {
    const ref = this.refOf(item)
    return ref && LOCAL_REF.test(ref) ? { schemaAt: ref } : {}
  }

  /** The schema of an operation's answer, 200 or the first 2xx, as JSON. */
  private answerOf(operation: OpenApiOperation): Schema | undefined {
    const responses = operation.responses ?? {}
    const status = "200" in responses ? "200" : Object.keys(responses).find((code) => /^2/.test(code))
    const answer = status === undefined ? undefined : this.resolved(responses[status])
    return jsonSchemaIn(answer?.content)
  }

  /** Does its list take a `limit`, so it can be asked for more at a time? */
  private takesLimit(item: OpenApiPathItem): boolean {
    return (item.get?.parameters ?? []).some((each) => this.resolved(each)?.name === "limit")
  }

  /** A list's query parameters, each resolved. */
  private queryParamsOf(operation: OpenApiOperation): OpenApiParameter[] {
    return (operation.parameters ?? [])
      .map((each) => this.resolved(each))
      .filter((each): each is OpenApiParameter => each?.in === "query" && typeof each.name === "string")
  }

  /**
   * How a list pages by offset (epic `data` I140):  FastAPI's `?limit=&offset=`, its answer `{ items, total, limit, offset }`.
   * - Its questions, else its wrapped answer's fields of those names.
   * - `most`:  its limit's schema's `maximum`, so a read never asks for more than it gives (a 422).
   * - `undefined`:  it doesn't, as far as its description says.
   */
  private offsetPagingOf(operation: OpenApiOperation, answer: Schema | undefined): PagesWith | undefined {
    const params = this.queryParamsOf(operation)
    const limit = params.find(({ name }) => LIMIT_NAMES.test(name!))
    const offset = params.find(({ name }) => OFFSET_NAMES.test(name!))
    if (limit && offset) {
      const most = this.resolved(limit.schema)?.maximum
      return { limit: limit.name!, offset: offset.name!, ...(most !== undefined && { most }) }
    }
    const said = Object.keys(this.propertiesOf(answer))
    const limitSaid = said.find((name) => LIMIT_NAMES.test(name))
    const offsetSaid = said.find((name) => OFFSET_NAMES.test(name))
    return limitSaid && offsetSaid ? { limit: limitSaid, offset: offsetSaid } : undefined
  }

  /**
   * The search a list is, when it can't be asked without its question (epic `data` I140):
   * FastAPI's `/api/search?q=`, `q` required.
   * - `example`:  what its description says to search for, its parameter's `example` or first `examples`.
   */
  private searchOf(operation: OpenApiOperation): { param: string; example?: string } | undefined {
    const param = this.queryParamsOf(operation).find(({ name, required }) => required && SEARCH_NAMES.test(name!))
    if (!param) return undefined
    const example = this.exampleOf(param)
    return { param: param.name!, ...(example !== undefined && { example }) }
  }

  /**
   * What a list is asked for by, each question it can't be answered without besides its search's (epic `data` P56):
   * `GET /api/runs?team=infra`, `team` required.
   * - Its value:  the example its description gives, which a verify asks with;  `""` for none, said in the notes.
   * - Written as Open-Meteo's forecasts are (epic `data` P33, J191):  `runs are asked for by their team`, so a `where`
   *   on that field goes to the server.
   * - `undefined` for a list that needs nothing.
   */
  private askedByOf(
    path: string,
    operation: OpenApiOperation,
    search: string | undefined
  ): Record<string, string> | undefined {
    const needed = this.queryParamsOf(operation).filter(({ name, required }) => required && name !== search)
    if (!needed.length) return undefined
    const askedBy: Record<string, string> = {}
    for (const param of needed) askedBy[param.name!] = this.exampleOf(param) ?? ""
    const unsaid = needed.filter(({ name }) => askedBy[name!] === "").map(({ name }) => `"${name}"`)
    if (unsaid.length) {
      this.notes.push(
        `${path} can't be read without ${unsaid.join(" and ")}, and its description gives no example to try:  verify asks it with a thing of the list it names, if one does, else skips it.`
      )
    }
    return askedBy
  }

  /**
   * What a list takes besides paging, from the questions its description gives it that it can be read without
   * (a list's own lines):  `undefined` for none.
   * - A question named as a field of its rows, asking one value (text, a number, yes or no;  never a list), is a
   *   filter:  `?job_id=` on jobs that each have a `job_id`.  One its rows don't have (`design_name`, `include_emulated`)
   *   isn't:  nothing in a row says what it does.  A list no schema typed keeps each, for a verify's read to say.
   * - A question naming its order (`order_by`), with the values it takes, is its orders:  each a field's name is in
   *   that field's order, which way round left for a verify to try;  one naming no field (`recency`) is said in the
   *   notes, for a person to say what it sorts by.
   * - Its search question, `search`:  which field it looks in is left for a verify to find.
   * - Its paging, the questions it's asked for by, and its search when it can't be read without it, are said elsewhere.
   */
  private listTakesOf(
    path: string,
    operation: OpenApiOperation,
    fields: Readonly<Record<string, FieldDescription>>,
    askedBy: Record<string, string> | undefined,
    pages: PagesWith | undefined
  ): ListTakes | undefined {
    const takes: ListTakes = {}
    for (const param of this.queryParamsOf(operation)) {
      const name = param.name!
      if (param.required || name in (askedBy ?? {})) continue
      if (LIMIT_NAMES.test(name) || OFFSET_NAMES.test(name) || name === pages?.limit || name === pages?.offset) continue
      const kinds = this.kindsOf(param.schema)
      if (SEARCH_NAMES.test(name) && !takes.search && kinds.every((kind) => kind === "string")) {
        takes.search = { param: name }
        continue
      }
      const values = this.valuesOf(param.schema)
      if (ORDER_NAMES.test(name) && values.length && !takes.orders) {
        takes.sortedWith = name
        takes.orders = values.map((value) => {
          const field = value.replace(/^-/, "")
          if (!(field in fields)) return { as: value }
          return { as: value, field, ...(value.startsWith("-") && { descending: true }) }
        })
        const unnamed = takes.orders.filter(({ field }) => field === undefined).map(({ as }) => `"${as}"`)
        if (unnamed.length) {
          this.notes.push(
            `${path}'s "${name}" takes ${unnamed.join(" and ")}, which name${unnamed.length === 1 ? "s" : ""} no field:  say what each sorts by under its list's line, in \`<things> can be sorted by:\`, \`- "<name>" as ${unnamed[0]}, by <field>\`.`
          )
        }
        continue
      }
      const isOneValue = kinds.length > 0 && kinds.every((kind) => ONE_VALUE_KINDS.has(kind))
      // a list no schema typed may hold it:  kept, for a verify to try once a read gives its fields
      const isUntyped = !Object.keys(fields).length
      if ((isUntyped || name in fields) && isOneValue) (takes.filters ??= []).push(name)
    }
    return Object.keys(takes).length ? takes : undefined
  }

  /** The kinds a parameter's schema says it holds, besides nothing:  `["string"]` for `anyOf: [string, null]`. */
  private kindsOf(schema: Schema | undefined): string[] {
    const resolved = this.resolved(schema)
    if (!resolved) return []
    const own = [resolved.type ?? []].flat()
    const each = (resolved.anyOf ?? resolved.oneOf ?? []).flatMap((one) => this.kindsOf(one))
    return [...new Set([...own, ...each])].filter((kind) => kind !== "null")
  }

  /** The text values a parameter's schema takes, each by name:  its `enum`, or its one `const`;  none, any. */
  private valuesOf(schema: Schema | undefined): string[] {
    const resolved = this.resolved(schema)
    if (!resolved) return []
    const own = [...(resolved.enum ?? []), ...(resolved.const === undefined ? [] : [resolved.const])]
    const each = (resolved.anyOf ?? resolved.oneOf ?? []).flatMap((one) => this.valuesOf(one))
    return [...new Set([...own, ...each])].filter((value): value is string => typeof value === "string")
  }

  /**
   * `fields`, with one for each question a list is asked for by that its rows leave out:
   * layer stacks asked for by `?system=`, with no `system` in a stack, get `its "system" is text`.
   * - Typed by the question's own schema.
   * - So `layer stacks are asked for by their system` names a field, and a read's `where its system is "x"` holds
   *   for what it reads:  the place writes the asked value onto each row (`RestCollection.askedBy`).
   * - Not for a list no schema typed:  a read fills its fields.
   * - SIDE EFFECT:  changes `fields`.
   */
  private withAskedFields(
    fields: Record<string, FieldDescription>,
    operation: OpenApiOperation,
    askedBy: Record<string, string> | undefined,
    path: string
  ): Record<string, FieldDescription> {
    if (!askedBy || !Object.keys(fields).length) return fields
    for (const param of this.queryParamsOf(operation)) {
      const name = param.name!
      if (!(name in askedBy) || name in fields) continue
      fields[name] = this.fieldOf(name, param.schema ?? {}, `${path}?${name}`, false, 0, new Set())
    }
    return fields
  }

  /**
   * SIDE EFFECT:  each list's `asksFrom`:  the questions its description takes, needed or not, that another list's things
   * answer by their name:  `?owner_id=` is an owner's, from `/owners` (its path's last word, one of it).
   * - So verify can ask one that answers 400 without (its description saying none is needed), and one needing a
   *   question its description gives no example of, with a real value.
   * - Of several lists, the one at the shortest address.
   */
  private notePlacesAsked(specPaths: ReadonlyMap<CollectionLook, string>): void {
    const lists = [...specPaths].sort(([, one], [, other]) => one.split("/").length - other.split("/").length)
    for (const [collection, path] of specPaths) {
      const asks: Record<string, string> = {}
      for (const { name } of this.queryParamsOf(this.document.paths![path]!.get!)) {
        const owner = /^(.+) id$/.exec(wordsFor(name!))?.[1]
        if (!owner) continue
        const from = lists.find(
          ([other, otherPath]) => other !== collection && oneNamedBy(wordsFor(lastWordOf(otherPath))) === owner
        )
        if (from) asks[name!] = from[0].at
      }
      if (Object.keys(asks).length) collection.asksFrom = asks
    }
  }

  /** What a parameter's description says to ask with:  its `example`, its first `examples`, or its schema's. */
  private exampleOf(param: OpenApiParameter): string | undefined {
    const schema = this.resolved(param.schema)
    const example = [param.example, ...(Array.isArray(param.examples) ? param.examples : []), schema?.example].find(
      (each) => typeof each === "string" || typeof each === "number"
    )
    return example === undefined ? undefined : `${example}`
  }

  ////////////////
  // ## One thing under each
  ////////////////

  /**
   * What's kept under each thing of a collection, at an address of its own:  a `GET` under a thing by id.
   * - ONE thing, answering one object, `/instances/{id}/snapshot` (`ListUnderSeen.isOne`).
   * - Or a list of them, `/jobs/{job_id}/steps` (epic `data` P56):  a job's steps, `a job's steps live at "..."`.
   *   - A field of its owner's holding them inside its row, by the same name, gives way to it:  read from there.
   * - Each is a collection of its own:
   *   - named by its last word, as an action is (`snapshot`, `steps`)
   *   - its fields from its schema, found at that address
   * - Its owner:  the collection whose address it's under,
   *   else the one its brace or the word before it names (`/systems/instance/{instance_id}/snapshot` is under `instances`).
   * - One with no owner found is said in the notes, and left out.
   * - `path`:  where its description has it, braces as written, for an action deeper under it (`actionsDeeper()`).
   */
  private recordsUnder(
    paths: Readonly<Record<string, OpenApiPathItem | undefined>>,
    prefix: string,
    specPaths: ReadonlyMap<CollectionLook, string>
  ): RecordUnder[] {
    const found: RecordUnder[] = []
    for (const [path, item] of Object.entries(paths)) {
      const words = path.replace(/^\/+|\/+$/g, "").split("/")
      const get = item?.get
      if (!get || words.filter((word) => HAS_BRACE.test(word)).length !== 1 || !HAS_BRACE.test(words.at(-2) ?? ""))
        continue
      const answer = this.answerOf(get)
      const isOne = this.isOneThing(answer)
      const list = isOne ? undefined : this.rowsOf(get)
      if (!isOne && !list) continue
      const owner = ownerOf(words, specPaths)
      if (!owner) {
        const what = isOne ? "one thing" : "a list"
        this.notes.push(`${path} answers ${what} under another, but no list of those is described:  read it by hand.`)
        continue
      }
      const schema = list ? list.item : answer!
      const { schemaAt } = list ?? this.itemAt(answer!)
      const name = lastWordOf(path)
      const fields = this.fieldsOf(schema, schemaAt ?? path)
      // a list under each:  its owner's own copy inside its row, by the same name, is read from there instead
      if (list && owner.fields?.[name]?.inside) delete owner.fields[name]
      found.push({
        owner,
        path,
        isOne,
        record: {
          name,
          at: underPlace(path, prefix).replace(HAS_BRACE, "{id}"),
          rows: [],
          paging: "none",
          pagesRead: 0,
          hasMore: false,
          ...(list?.rowsAt !== undefined && { rowsAt: list.rowsAt }),
          ...(schemaAt !== undefined && { schemaAt }),
          ...(get.tags?.[0] !== undefined && { tag: get.tags[0] }),
          ...("id" in fields && { idAt: "id" }),
          fields
        }
      })
    }
    return found
  }

  /**
   * SIDE EFFECT:  each action on something in a list under a thing, by its last word, is that list's type's
   * (epic `data` P56):  `POST /jobs/{job_id}/steps/{step_id}/retry` is a step's `retry`.
   * - Its braces stay as written:  the place fills each from the step, and from where it read the step
   *   (`RestPlace.call()`), so `{job_id}` is its job's.
   * - One under nothing read as a list is said in the notes, to read by hand.
   */
  private actionsDeeper(
    paths: Readonly<Record<string, OpenApiPathItem | undefined>>,
    prefix: string,
    records: readonly RecordUnder[]
  ): void {
    for (const [path, item] of Object.entries(paths)) {
      const words = path.replace(/^\/+|\/+$/g, "").split("/")
      if (!item || words.filter((word) => HAS_BRACE.test(word)).length < 2 || !HAS_BRACE.test(words.at(-2) ?? ""))
        continue
      const under = `/${words.slice(0, -2).join("/")}`
      const list = records.find(({ path: at, isOne }) => !isOne && at.replace(/\/+$/, "") === under)
      for (const method of WRITE_METHODS) {
        const operation = item[method]
        if (!operation) continue
        if (!list) {
          const owner = words.filter((word) => !HAS_BRACE.test(word)).at(-2) ?? ""
          this.notes.push(
            `${method.toUpperCase()} ${path} acts on something inside ${articledWords(owner)}:  read it by hand.`
          )
          continue
        }
        const verb = wordsFor(words.at(-1)!)
        const operations = (list.record.operations ??= {})
        const name = verb in operations ? `${verb} ${method}` : verb
        operations[name] = this.operationFor(method.toUpperCase(), underPlace(path, prefix), operation, path)
        break
      }
    }
  }

  /** What a schema holds, as `rowsFieldIn()` asks:  a list of things (objects, or references to them), of plain values, or no list. */
  private listKindOf(schema: Schema | undefined): ListKind {
    const resolved = this.resolved(schema)
    if (resolved?.type !== "array") return undefined
    const item = this.resolved(resolved.items)
    return item && (item.type === "object" || item.properties || item.allOf || item.anyOf) ? "things" : "values"
  }

  /**
   * ONE thing at `path`, not a list:  its answer's schema is one object, with fields that aren't a list's rows
   * (`isOneThing()`), or with any it likes (FastAPI's `additionalProperties: true`);  `undefined` for any other,
   * or one a read must ask a question of.
   * - Several lists in it are its fields, not rows:  `{ images: [...], uploaded: [...] }`.
   */
  private oneThingOf(path: string, operation: OpenApiOperation): ListAt | undefined {
    if (this.rowsOf(operation)) return undefined
    const written = this.answerOf(operation)
    const answer = this.resolved(written)
    if (!answer || answer.type === "array") return undefined
    const isFreeForm = answer.type === "object" && !Object.keys(this.propertiesOf(answer)).length
    if (!isFreeForm && !this.isOneThing(answer)) return undefined
    if (this.askedByOf(path, operation, undefined)) return undefined
    return { item: isFreeForm ? {} : answer, answer, ...(written && this.itemAt(written)) }
  }

  /** Is `answer` one object with fields, not a list, nor one wrapped under a name a list's rows go under? */
  private isOneThing(answer: Schema | undefined): boolean {
    const resolved = this.resolved(answer)
    if (!resolved || resolved.type === "array") return false
    const properties = this.propertiesOf(resolved)
    const isWrappedList = ROWS_FIELDS.some(
      (name) => properties[name] && this.resolved(properties[name])?.type === "array"
    )
    return !isWrappedList && Object.keys(properties).length > 0
  }

  ////////////////
  // ## Writes and actions
  ////////////////

  /**
   * What can be done to the collection at `path` besides reading, by name:  see the class.
   * - `at` is its address under the place's, for the addresses it writes.
   */
  private operationsOf(
    path: string,
    at: string,
    paths: Readonly<Record<string, OpenApiPathItem | undefined>>
  ): Record<string, OperationDescription> | undefined {
    const operations: Record<string, OperationDescription> = {}
    const under = (other: string) => `${at}${other.slice(path.length)}`
    const own = paths[path]
    if (own?.post) operations.add = this.operationFor("POST", at, own.post)
    for (const [other, item] of Object.entries(paths)) {
      if (!item || !isUnder(other, path)) continue
      const rest = other
        .slice(path.length)
        .replace(/^\/|\/$/g, "")
        .split("/")
      if (!HAS_BRACE.test(rest[0] ?? "")) continue
      if (rest.length === 1) {
        // the thing by id:  a change, and a delete
        const change = item.patch
          ? (["PATCH", item.patch] as const)
          : item.put
            ? (["PUT", item.put] as const)
            : undefined
        if (change) operations.change = this.operationFor(change[0], under(other), change[1], other)
        if (item.delete) operations.delete = this.operationFor("DELETE", under(other), item.delete, other)
        continue
      }
      // an action taking one more input in its address, by the word before it:  `/{id}/move/{queue}` is `move`,
      // its `queue` written under it (epic `data` I114)
      // - NOT a list's things under it, `/{site_id}/racks/{rack_id}`:  there's a list to read at `/{site_id}/racks`
      const listUnder = () =>
        Object.entries(paths).some(
          ([each, at]) => at?.get && each.replace(/\/$/, "") === other.replace(/\/?\{[^{}/]+\}\/?$/, "")
        )
      const takesInput = rest.length === 3 && HAS_BRACE.test(rest[2]!) && !HAS_BRACE.test(rest[1]!) && !listUnder()
      // deeper:  an action on something inside a thing, `/{job_id}/steps/{step_id}/retry`, is that thing's
      // (`actionsDeeper()`)
      if (rest.length > 2 && !takesInput) continue
      // an action route under a thing by id, by its last word:  `/{id}/enqueue/`, NOT a list under it (a `GET`)
      if (rest.length !== 2 && !takesInput) continue
      const verb = wordsFor(rest[1]!)
      for (const method of WRITE_METHODS) {
        const operation = item[method]
        if (!operation) continue
        const name = verb in operations ? `${verb} ${method}` : verb
        operations[name] = this.operationFor(method.toUpperCase(), under(other), operation, other)
        break
      }
    }
    return Object.keys(operations).length ? operations : undefined
  }

  /** One operation:  its method, its address, and what it takes, each brace and body field. */
  private operationFor(method: string, at: string, operation: OpenApiOperation, path = at): OperationDescription {
    const params: Record<string, FieldKind> = {}
    for (const brace of path.matchAll(/\{([^{}/]+)\}/g)) {
      const parameter = (operation.parameters ?? [])
        .map((each) => this.resolved(each))
        .find((each) => each?.name === brace[1])
      params[brace[1]!] = kindOfSchema(this.resolved(parameter?.schema)) ?? "text"
    }
    const body = jsonSchemaIn(this.resolved(operation.requestBody)?.content)
    // a body of one thing or a list of them, NetBox's:  the one
    const one = this.resolved(body)?.oneOf?.find((each) => this.resolved(each)?.type !== "array") ?? body
    for (const [name, field] of Object.entries(this.propertiesOf(one))) {
      if (!this.resolved(field)?.readOnly) params[name] = kindOfSchema(this.resolved(field)) ?? "inside"
    }
    const ref = one && this.refOf(one)
    const bodyAt = ref && LOCAL_REF.test(ref) ? ref : undefined
    return {
      method,
      at,
      ...(Object.keys(params).length && { params }),
      ...(bodyAt && { bodyAt }),
      state: { is: "unverified" }
    }
  }

  ////////////////
  // ## Fields
  ////////////////

  /** Each field of `schema`, as a look at rows would describe it, with what the schema says more. */
  private fieldsOf(
    schema: Schema,
    at: string,
    depth = 0,
    seen: ReadonlySet<string> = new Set()
  ): Record<string, FieldDescription> {
    const resolved = this.resolved(schema)
    const required = new Set(resolved?.required ?? this.allOfRequired(schema))
    const fields: Record<string, FieldDescription> = {}
    for (const [name, field] of Object.entries(this.propertiesOf(schema))) {
      fields[name] = this.fieldOf(name, field, `${at}/properties/${name}`, required.has(name), depth, seen)
    }
    return fields
  }

  /** One field:  see `fieldsOf()`. */
  private fieldOf(
    name: string,
    schema: Schema,
    at: string,
    isRequired: boolean,
    depth: number,
    seen: ReadonlySet<string>
  ): FieldDescription {
    const pointer = this.refOf(schema)
    const schemaAt = pointer && LOCAL_REF.test(pointer) ? pointer : at
    const field = this.resolved(schema) ?? {}
    const words = wordsFor(name)
    const said: Partial<FieldDescription> = {
      schemaAt,
      ...(field.readOnly && { isReadOnly: true }),
      ...(isRequired && !field.readOnly && !field.nullable && { isRequired: true }),
      ...(field.example !== undefined && typeof field.example !== "object" && { example: field.example }),
      ...(field.format !== undefined && { format: field.format }),
      ...(field.minLength !== undefined && { minLetters: field.minLength }),
      ...(field.maxLength !== undefined && { maxLetters: field.maxLength }),
      ...(field.minimum !== undefined && { minimum: field.minimum }),
      ...(field.maximum !== undefined && { maximum: field.maximum })
    }
    if (pointer && !LOCAL_REF.test(pointer)) {
      this.notes.push(
        `"${name}" is described in another file, ${pointer}:  only this file's schemas are read, so it's left untyped.`
      )
      return { words, type: "text", ...said, leftOut: `Its schema is in another file, ${pointer}.` }
    }
    const choices = field.enum?.filter((each) => each !== null && each !== "").map(String)
    if (choices?.length && oneOfWords(choices)) said.choices = choices
    const kind = kindOfSchema(field)
    if (kind) {
      // a yes or no, or a list of choices, that can be `null`:  `yes, no or nothing`, `one of a, b or nothing`, so a
      // `null` isn't read as no, nor as its first choice
      const canBeNull = !!(field.nullable || plainSchema(field).nullable || field.enum?.includes(null))
      if (canBeNull && (kind === "yes or no" || (kind === "text" && said.choices))) said.canBeNothing = true
      return { words: kind === "yes or no" ? yesOrNoWords(words) : words, type: kind, ...said }
    }
    const isList = field.type === "array"
    const inside = isList ? (field.items ?? {}) : schema
    const ref = this.refOf(inside)
    if (ref && seen.has(ref))
      return { words, type: "inside", ...said, isItsOwner: true, ...(isList && { isListInside: true }) }
    if (!Object.keys(this.propertiesOf(inside)).length) {
      const resolvedInside = this.resolved(inside)
      // its schema doesn't fix its shape, an API's `meta`:  an object, held whole, whatever keys it has
      if (!isList && this.isFreeForm(resolvedInside)) return { words, type: "object", ...said, isFreeForm: true }
      const leftOut =
        resolvedInside?.additionalProperties !== undefined
          ? MAP_BY_NAME
          : isSeveralKinds(resolvedInside)
            ? SEVERAL_KINDS
            : TOO_DEEP
      return { words, type: "inside", ...said, leftOut }
    }
    if (depth >= DEEPEST_INSIDE) return { words, type: "inside", ...said, leftOut: TOO_DEEP }
    const next = ref ? new Set([...seen, ref]) : seen
    return {
      words,
      type: "inside",
      ...said,
      // named fields, and any others it likes:  an object type, keeping them all
      ...(allowsOthers(this.resolved(inside)) && { keepsEveryKey: true }),
      inside: this.fieldsOf(inside, ref ?? `${at}/items`, depth + 1, next),
      ...(ref && LOCAL_REF.test(ref) && { insideSchemaAt: ref }),
      ...(isList && { isListInside: true })
    }
  }

  /**
   * Does `schema` hold an object whose shape it doesn't fix (epic `data`, a free-form field):
   * - no properties, and any others it likes:  no `additionalProperties`, `true` or `{}`;  FastAPI's `dict`, an API's `meta`
   * - or one of several objects, each its own shape:  a `oneOf` of things, `placement` as a rack's or a shelf's
   * - or nothing said at all, `{}`
   * - NOT a map whose values its schema types, `additionalProperties: { type: "string" }`:  a map by name, left out
   * - NOT one of several plain kinds, `anyOf: [{ type: "integer" }, { type: "string" }]`
   */
  private isFreeForm(schema: Schema | undefined): boolean {
    if (!schema) return false
    const kinds = schema.anyOf ?? schema.oneOf
    if (kinds?.length) {
      return kinds.every((each) => {
        const kind = this.resolved(each)
        return !!kind && (isNothing(kind) || kind.type === "object" || !!kind.properties || !!kind.allOf)
      })
    }
    if (Array.isArray(schema.type) || (schema.type !== undefined && schema.type !== "object")) return false
    return schema.additionalProperties === undefined || allowsOthers(schema)
  }

  /** The properties of `schema`, its `allOf`s' merged. */
  private propertiesOf(schema: Schema | undefined): Record<string, Schema> {
    const resolved = this.resolved(schema)
    if (!resolved) return {}
    const merged: Record<string, Schema> = {}
    for (const part of resolved.allOf ?? []) Object.assign(merged, this.propertiesOf(part))
    return { ...merged, ...resolved.properties }
  }

  /** What an `allOf`'s parts say every thing has. */
  private allOfRequired(schema: Schema): string[] {
    return (this.resolved(schema)?.allOf ?? []).flatMap((part) => this.resolved(part)?.required ?? [])
  }

  /**
   * The reference a schema is:  its own, or an `allOf` of one, or an `anyOf` / `oneOf` of one and nothing else
   * (FastAPI's `anyOf: [{ $ref }, { type: "null" }]`).
   * - What names the type inside, and says a schema holds itself.
   */
  private refOf(schema: Schema): string | undefined {
    if (schema.$ref) return schema.$ref
    const allOf = schema.allOf?.find((each) => each.$ref)?.$ref
    if (allOf) return allOf
    const others = (schema.anyOf ?? schema.oneOf)?.filter((each) => !isNothing(each))
    return others?.length === 1 ? others[0]!.$ref : undefined
  }

  ////////////////
  // ## References
  ////////////////

  /**
   * `value` with its local `$ref` followed, as deep as it goes;  one `allOf` of a single reference too
   * (`{ allOf: [{ $ref }], nullable: true }`, NetBox's).
   * - An `anyOf` / `oneOf` of one kind and nothing (FastAPI's `Optional[...]`) is that kind, `nullable`;
   *   and its 3.1 forms are read as 3.0's (`plainSchema()`):  a type list, `const`, `examples`.
   * - A reference into another file, or one that isn't there:  `undefined`, said in the notes.
   */
  resolved<Value extends { $ref?: string }>(value: Value | undefined): Value | undefined {
    let each: Value | undefined = value
    for (let hops = 0; each?.$ref && hops < 32; hops++) {
      if (!LOCAL_REF.test(each.$ref)) {
        this.notes.push(`${each.$ref} is in another file:  only this file's references are read.`)
        return undefined
      }
      const found = pointedAt(this.document, each.$ref) as Value | undefined
      if (found === undefined) this.notes.push(`${each.$ref} isn't in the description.`)
      each = found
    }
    const schema = each as Schema | undefined
    if (!schema || typeof schema !== "object") return each
    const single = schema.allOf
    if (single?.length === 1 && !schema.properties) {
      const { allOf: _one, ...rest } = schema
      return plainSchema({ ...(this.resolved(single[0]) as object), ...rest }) as Value
    }
    const others = schema.anyOf ?? schema.oneOf
    const kinds = others?.filter((other) => !isNothing(this.resolved(other)))
    if (others && kinds?.length === 1 && !schema.properties) {
      const { anyOf: _any, oneOf: _one, ...rest } = schema
      const mayBeNothing = kinds.length < others.length
      return plainSchema({
        ...(this.resolved(kinds[0]) as object),
        ...rest,
        ...(mayBeNothing && { nullable: true })
      }) as Value
    }
    return plainSchema(schema) as Value
  }

  /** What the agent reads of it:  a summary, never the whole description (J248). */
  private summary(collections: readonly CollectionLook[]): string {
    const { info, openapi } = this.document
    const tags = [...new Set(collections.map(({ tag }) => tag).filter(Boolean))]
    return [
      `${info?.title ?? "An API"}, OpenAPI ${openapi}${info?.version ? `, version ${info.version}` : ""}.`,
      ...(info?.description ? [info.description.slice(0, 2000)] : []),
      ...(tags.length ? [`Tags:  ${tags.join(", ")}.`] : []),
      `Its lists:  ${collections.map(({ name, at }) => `${name} (${at})`).join(", ")}.`
    ].join("\n")
  }
}

////////////////
// ## Helpers
////////////////

/** The JSON schema of a body or an answer's content:  `application/json`'s, else any `+json`. */
function jsonSchemaIn(content: Record<string, { schema?: Schema }> | undefined): Schema | undefined {
  if (!content) return undefined
  const type = Object.keys(content).find((each) => /json/i.test(each))
  return type === undefined ? undefined : content[type]?.schema
}

/** What a plain schema holds, in a field's words:  `undefined` for an object, or a list of them. */
function kindOfSchema(_schema: Schema | undefined): FieldKind | undefined {
  if (!_schema) return undefined
  const { type, format, items } = plainSchema(_schema)
  if (type === "string" && (format === "date" || format === "date-time")) return "date"
  if (type === "string" && (format === "uri" || format === "url")) return "link"
  if (type === "string") return "text"
  if (type === "integer" || type === "number") return "number"
  if (type === "boolean") return "yes or no"
  if (type === "null") return "nothing"
  if (type === "array" && items) {
    const item = kindOfSchema(items.$ref ? undefined : items)
    if (item === "link") return "list of links"
    if (item === "text" || item === "date") return "list of text"
    if (item === "number") return "list of numbers"
  }
  return undefined
}

/**
 * `schema` in 3.0's words, for what OpenAPI 3.1 (JSON Schema's) says otherwise (epic `data` I109):
 * - a type list with `"null"` in it:  the one type left, `nullable`;  several left stay a list, read by hand
 * - `const`:  an `enum` of its one value
 * - `examples`, a list:  its first is the `example`
 * - The same object back when there's nothing to change:  pure, so the free helpers use it too.
 */
function plainSchema(schema: Schema): Schema {
  const { type } = schema
  const types = Array.isArray(type) ? type.filter((each) => each !== "null") : undefined
  const isNullable = Array.isArray(type) && types!.length < type.length
  const hasConst = schema.const !== undefined && schema.enum === undefined
  const hasExamples = Array.isArray(schema.examples) && schema.example === undefined && schema.examples.length > 0
  if (!types && !hasConst && !hasExamples) return schema
  return {
    ...schema,
    ...(types && { type: types.length === 1 ? types[0] : types.length ? types : "null" }),
    ...(isNullable && { nullable: true }),
    ...(hasConst && { enum: [schema.const] }),
    ...(hasExamples && { example: (schema.examples as unknown[])[0] })
  }
}

/** Does `schema` let an object hold fields it doesn't name, any value each:  `additionalProperties` `true` or `{}`? */
function allowsOthers(schema: Schema | undefined): boolean {
  const more = schema?.additionalProperties
  return more === true || (!!more && typeof more === "object" && !Object.keys(more).length)
}

/** Is `schema` the one that says "nothing":  `{ type: "null" }`, `{ const: null }`, `{ enum: [null] }`? */
function isNothing(schema: Schema | undefined): boolean {
  if (!schema) return false
  const { type } = schema
  if (type === "null" || (Array.isArray(type) && type.every((each) => each === "null"))) return true
  if (schema.const === null) return true
  return Array.isArray(schema.enum) && schema.enum.length > 0 && schema.enum.every((each) => each === null)
}

/** Does `schema` hold one of several kinds:  an `anyOf` / `oneOf` left, or a type list of two or more? */
function isSeveralKinds(schema: Schema | undefined): boolean {
  return Boolean(schema?.anyOf ?? schema?.oneOf) || Array.isArray(schema?.type)
}

/**
 * Where one thing of the list at `path` is read by its id, under the place's address:  its description's own `GET`
 * route a brace below it, `/types/{type_id}`.
 * - `undefined`:  its description offers none.
 */
function oneAtOf(
  path: string,
  at: string,
  paths: Readonly<Record<string, OpenApiPathItem | undefined>>
): string | undefined {
  const base = path.replace(/\/+$/, "")
  const other = Object.keys(paths).find(
    (each) => paths[each]?.get && each.startsWith(`${base}/`) && /^\{[^{}/]+\}\/?$/.test(each.slice(base.length + 1))
  )
  return other === undefined ? undefined : `${at.replace(/\/+$/, "")}${other.slice(base.length)}`
}

/** Is there a thing by id under `path`:  `/background-tasks/{id}/`? */
function hasThingsUnder(path: string, paths: Readonly<Record<string, OpenApiPathItem | undefined>>): boolean {
  return Object.keys(paths).some((other) => isUnder(other, path) && HAS_BRACE.test(other.slice(path.length)))
}

/**
 * Is `other` a path under `path`, a word at a time:  `/api/jobs/{id}` is under `/api/jobs`;
 * `/api/jobs-archive/{id}` isn't (epic `data` I140).
 */
function isUnder(other: string, path: string): boolean {
  return other.startsWith(`${path.replace(/\/+$/, "")}/`) && other.replace(/\/+$/, "") !== path.replace(/\/+$/, "")
}

/** One thing of a collection, in words:  `jobs` => `a job`. */
function articledWords(collection: string): string {
  const one = P.singularize(wordsFor(collection))
  return `${/^[aeiou]/i.test(one) ? "an" : "a"} ${one}`
}

/** How every list that pages by offset pages, the way most of them do:  `undefined` for none. */
function pagesWithOf(paged: readonly PagesWith[]): PagesWith | undefined {
  const counts = new Map<string, number>()
  for (const { limit, offset } of paged) counts.set(`${limit} ${offset}`, (counts.get(`${limit} ${offset}`) ?? 0) + 1)
  const [usual] = [...counts.entries()].sort(([, a], [, b]) => b - a)[0] ?? []
  if (!usual) return undefined
  const [limit, offset] = usual.split(" ") as [string, string]
  const mosts = paged.filter((each) => each.limit === limit && each.offset === offset && each.most !== undefined)
  const most = mosts.length ? Math.min(...mosts.map((each) => each.most!)) : undefined
  return { limit, offset, ...(most !== undefined && { most }) }
}

/** `path` under the place's own path, `prefix`:  `/api/jobs/` under `/api` is `/jobs/`. */
function underPlace(path: string, prefix: string): string {
  return prefix && path.startsWith(`${prefix}/`) ? path.slice(prefix.length) : path
}

/**
 * The collection a path of one thing under another's is under, by the path's `words` (see `recordsUnder()`):
 * the one at the address before its brace, else the one its brace's name or the word before it names, if just one.
 */
function ownerOf(words: readonly string[], specPaths: ReadonlyMap<CollectionLook, string>): CollectionLook | undefined {
  const before = `/${words.slice(0, -2).join("/")}`
  for (const [collection, path] of specPaths) if (path.replace(/\/+$/, "") === before) return collection
  const brace = words.at(-2)!.replace(/[{}]/g, "")
  const named = [brace.replace(/[-_ ]?id$/i, ""), words.at(-3) ?? ""].map((each) => P.singularize(wordsFor(each)))
  for (const name of named) {
    if (!name) continue
    const matching = [...specPaths.keys()].filter((collection) => P.singularize(wordsFor(collection.name)) === name)
    if (matching.length === 1) return matching[0]
  }
  return undefined
}

/** A path's last word:  `/api/tenancy/tenant-groups/` => `tenant-groups`. */
function lastWordOf(path: string): string {
  return path.replace(/\/+$/, "").split("/").pop() ?? path
}

/**
 * SIDE EFFECT:  two collections with one name are named by the word before it too:
 * NetBox's `/dcim/interfaces/` and `/virtualization/interfaces/`, `dcim interfaces` and `virtualization interfaces`.
 */
function nameApart(collections: CollectionLook[]): void {
  const counts = countsOf(collections)
  for (const collection of collections) {
    if (counts.get(collection.name)! < 2) continue
    const words = collection.at.replace(/\/+$/, "").split("/")
    collection.name = `${words.filter((word) => !HAS_BRACE.test(word)).at(-2) ?? ""} ${collection.name}`.trim()
  }
  // still the same:  each by a word further up its path, never a version's nor `api`, till they differ or it has none:
  // `/api/v1/maintenance/calendar` and `/api/v1/option3/maintenance/calendar`, a `option3 maintenance calendar`
  for (let up = 3; up <= MOST_WORDS_UP; up++) {
    const again = countsOf(collections)
    for (const collection of collections) {
      if (again.get(collection.name)! < 2) continue
      const words = collection.at
        .replace(/\/+$/, "")
        .split("/")
        .filter((word) => word && !HAS_BRACE.test(word))
      const word = words.at(-up)
      if (word !== undefined && !UNTELLING_WORD.test(word)) collection.name = `${word} ${collection.name}`
    }
  }
}

/** How far up its path a collection's name looks for a word to tell it from another's. */
const MOST_WORDS_UP = 5

/** A word in a path that tells nothing of what's there:  `api`, `v1`. */
const UNTELLING_WORD = /^(?:api|v\d+(?:\.\d+)*)$/i

/** How many collections go by each name. */
function countsOf(collections: readonly CollectionLook[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const { name } of collections) counts.set(name, (counts.get(name) ?? 0) + 1)
  return counts
}

/** What a JSON pointer, `#/components/schemas/Tenant`, points at in `document`. */
function pointedAt(document: unknown, pointer: string): unknown {
  let each: unknown = document
  for (const part of pointer.slice(2).split("/")) {
    const key = part.replace(/~1/g, "/").replace(/~0/g, "~")
    each = (each as Record<string, unknown> | undefined)?.[key]
  }
  return each
}

////////////////
// ## Its shapes
////////////////

/** A schema, as far as it's read:  JSON Schema's, as OpenAPI 3.0 and 3.1 have it. */
export type Schema = {
  $ref?: string
  /** One type, or 3.1's list of them:  `["string", "null"]`. */
  type?: string | string[]
  format?: string
  properties?: Record<string, Schema>
  additionalProperties?: unknown
  items?: Schema
  required?: string[]
  enum?: unknown[]
  /** 3.1's one legal value. */
  const?: unknown
  allOf?: Schema[]
  oneOf?: Schema[]
  anyOf?: Schema[]
  readOnly?: boolean
  nullable?: boolean
  example?: unknown
  /** 3.1's examples, a list. */
  examples?: unknown
  minLength?: number
  maxLength?: number
  minimum?: number
  maximum?: number
  description?: string
}

/** Where a list is:  its rows' schema, and where they are in a wrapped answer. */
type ListAt = { item: Schema; answer?: Schema; rowsAt?: string; nextAt?: string; schemaAt?: string }

/** One thing or list under each thing of a collection:  see `PlaceSpec.recordsUnder()`. */
type RecordUnder = {
  /** The collection whose things it's under. */
  owner: CollectionLook
  /** It, a collection of its own. */
  record: CollectionLook
  /** Where its description has it, braces as written:  `/api/jobs/{job_id}/steps`. */
  path: string
  /** ONE thing under each, not a list. */
  isOne: boolean
}

/** A parameter, as far as it's read. */
type OpenApiParameter = {
  $ref?: string
  name?: string
  in?: string
  required?: boolean
  schema?: Schema
  example?: unknown
  /** 3.1's, or a map of named examples. */
  examples?: unknown
}

/** One operation. */
export type OpenApiOperation = {
  operationId?: string
  description?: string
  tags?: string[]
  deprecated?: boolean
  parameters?: OpenApiParameter[]
  requestBody?: { $ref?: string; content?: Record<string, { schema?: Schema }> }
  responses?: Record<string, { $ref?: string; content?: Record<string, { schema?: Schema }> }>
}

/** What one path offers, by method. */
export type OpenApiPathItem = Partial<Record<"get" | "post" | "put" | "patch" | "delete", OpenApiOperation>>

/** An OpenAPI description, as far as it's read. */
export type OpenApiDocument = {
  openapi?: string
  swagger?: string
  info?: { title?: string; version?: string; description?: string }
  servers?: Array<{ url?: string }>
  paths?: Record<string, OpenApiPathItem | undefined>
  components?: { schemas?: Record<string, Schema> }
}
