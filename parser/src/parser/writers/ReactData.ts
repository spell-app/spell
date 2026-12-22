import { P } from "spell/parser/parser"

import { isCoreCall, objectText, unwrapped } from "./jsShapes"
import type { PlaceMap, OutputProfile } from "./OutputProfile"
import { forEachNode } from "./WriterProject"

/** The two endpoint kinds RTK Query has:  a read, and a write. */
type EndpointKind = "query" | "mutation"

/** A write's kinds:  a new thing, a change to one, one removed. */
export type WriteKind = "add" | "update" | "remove"

/** How a write's kind asks its server. */
const WRITE_METHODS: Record<WriteKind, ReactEndpoint["method"]> = { add: "POST", update: "PATCH", remove: "DELETE" }

/** How long `it never changes` holds what it read, in seconds, once nothing uses it:  an hour. */
const NEVER_CHANGES_HOLD = 3600

/****************
 * ### `ReactData`
 * The React writer's data adapter (`ReactWriter`):  a project's places as the app's RTK Query endpoints and hooks.
 * - Each place's facts, from its line (`core.place(...)`):  its collections, their addresses and server filters,
 *   the lists under a thing, and how fresh it keeps what it reads.
 * - Each read and write a page makes, as an endpoint of the feature's `api.ts`, added to the app's one API object with
 *   `injectEndpoints()`;  or the app's own endpoint, when it has one for that method and path (`existing`).
 * - Where a place's reads land in the app:  the profile's `data.places`, by the place's name.
 * - Knows nothing of drawing, nor of how the writer writes expressions:  the writer hands it TypeScript's names.
 ****************/
export class ReactData {
  /** Each place, by its name:  `@spell/examples/PublicServers#jsonplaceholder`. */
  readonly places = new Map<string, ReactPlace>()

  /** Each endpoint written so far, by its name:  `getTodos`. */
  readonly endpoints = new Map<string, Endpoint>()

  /** The filters each read of a list gave, by its endpoint's name:  `readList()` writes one endpoint for them all. */
  private readonly listReads = new Map<string, Array<Array<{ name: string; type: string; asked?: boolean }>>>()

  /** Each tag type the endpoints use:  `Todo`. */
  readonly tagTypes = new Set<string>()

  constructor(
    private readonly profile: OutputProfile,
    /** The feature folder:  `public-servers`. */
    private readonly feature: string,
    /** The app's own endpoints, reused by method and path. */
    private readonly existing: readonly ReactEndpoint[] = [],
    /**
     * Writing a PREVIEW (the editor's React tab), not an export:  a place the profile doesn't map, or a collection
     * whose line gives no address, is read from an address of its own name (`/my-tasks/tasks`), never stopping it.
     */
    private readonly preview = false
  ) {}

  /** The type of a saved thing's `id`:  the profile's `data.idType`, else `number`. */
  get idType(): "number" | "string" {
    return this.profile.data.idType ?? "number"
  }

  ////////////////
  // ## Places
  ////////////////

  /** SIDE EFFECT:  notes every place `files` declare (`places`), from its `core.place(..., { ... })`. */
  notePlaces(files: P.ASTNode[][]): void {
    forEachNode(files, (node) => {
      if (!isCoreCall(node) || (node as P.ASTScopedMethodInvocation).methodName !== "place") return
      const details = (node as P.ASTScopedMethodInvocation).args.args?.[1]
      const object = details && unwrapped(details)
      if (!(object instanceof P.ASTObjectLiteral)) return
      const name = objectText(object, "name")
      if (!name) return
      const kind = objectText(object, "kind")
      const place: ReactPlace = { name, ...(kind && { kind }), collections: new Map(), listsUnder: new Map() }
      for (const [key, value] of entriesOf(object)) {
        if (key === "checkedEvery" || key === "freshFor" || key === "holdFor") place[key] = numberOf(value)
        if (key === "neverChanges") place.neverChanges = true
        // how many it gives at a time, asked:  `its next page is asked for with "limit" and "offset"`
        if (/^pagesBy(?:Offset|Number|LastId)$/.test(key) && value instanceof P.ASTObjectLiteral)
          place.sizeAskedWith ??= objectText(value, "limit")
        if (key === "pageSizeAskedWith" && value instanceof P.ASTStringLiteral)
          place.sizeAskedWith ??= value.quote ? value.value : (JSON.parse(value.value) as string)
        if (key === "collections" && value instanceof P.ASTObjectLiteral) {
          for (const [collection, about] of entriesOf(value)) {
            if (!(about instanceof P.ASTObjectLiteral)) continue
            const at = objectText(about, "at")
            const filters = entriesOf(about).find(([it]) => it === "filters")?.[1]
            const fields = entriesOf(about).find(([it]) => it === "fields")?.[1]
            const namesId = fields instanceof P.ASTObjectLiteral && entriesOf(fields).some(([it]) => it === "id")
            const idNamed = fields instanceof P.ASTObjectLiteral ? objectText(fields, "id") : undefined
            const askedBy = textsOf(entriesOf(about).find(([it]) => it === "askedBy")?.[1])
            const isOne = entriesOf(about).some(([it]) => it === "isOne")
            place.collections.set(plainKey(collection), {
              ...(at && { at }),
              filters: textsOf(filters),
              ...(namesId && { namesId }),
              ...(idNamed && { idNamed }),
              ...(askedBy.length && { askedBy }),
              ...(isOne && { isOne })
            })
          }
        }
        if (key === "listsUnder" && value instanceof P.ASTObjectLiteral) {
          for (const [collection, fields] of entriesOf(value)) {
            if (!(fields instanceof P.ASTObjectLiteral)) continue
            const lists = new Map<string, string>()
            for (const [field] of entriesOf(fields)) {
              const path = objectText(fields, field)
              if (path) lists.set(field, path)
            }
            place.listsUnder.set(plainKey(collection), lists)
          }
        }
      }
      this.places.set(name, place)
    })
  }

  /**
   * Where `path`, on place `placeName`, is on the app's server:  the profile's `data.places`.
   * - `undefined` when the profile doesn't say, or says it's a file:  the writer stops, naming it.
   */
  appPath(placeName: string, path: string): string | undefined {
    const map = this.placeMapOf(placeName)
    if (!map) return this.preview ? `/${slugOf(placeName.split("#").pop()!)}${path}` : undefined
    if ("base" in map) return `${map.base.replace(/\/$/, "")}${path}`
    if ("paths" in map) {
      const mapped = map.paths[path]
      return typeof mapped === "string" ? mapped : mapped && "at" in mapped ? mapped.at : undefined
    }
    return undefined
  }

  /**
   * The profile's map of place `placeName`:
   * by its name, else its name said with spaces or `_`, in any case (`#rest countries`).
   */
  private placeMapOf(placeName: string): PlaceMap | undefined {
    const places = this.profile.data.places
    if (places[placeName]) return places[placeName]
    const said = (name: string) => name.replace(/[_\s]+/g, " ").toLowerCase()
    const key = Object.keys(places).find((it) => said(it) === said(placeName))
    return key ? places[key] : undefined
  }

  /**
   * What place `placeName` calls how many it gives at a time, when its line says (`its next page is asked for with
   * "limit" and "offset"`, `asked for with "per_page"`):  a read of the first few asks it for that many.
   */
  sizeAskedWith(placeName: string): string | undefined {
    return this.places.get(placeName)?.sizeAskedWith
  }

  /** Does place `placeName` keep nothing it's sent (`PlaceMap.keepsNothing`)?  Its writes change the lists read. */
  keepsNothing(placeName: string): boolean {
    return !!this.placeMapOf(placeName)?.keepsNothing
  }

  /** The tag type of `type`'s endpoints:  the app's own, when the profile maps it (`data.tags`), else `type`. */
  tagOf(type: string): string {
    return this.profile.data.tags?.[type] ?? type
  }

  /**
   * The options a hook reading place `placeName` is called with, from what its line SAYS (never what Spell assumes):
   * - `check it every 30 seconds`:  `pollingInterval: 30_000`, paused while the tab is hidden if the profile says so
   * - `it is fresh for 30 seconds`:  `refetchOnMountOrArgChange: 30`
   * - none:  `[]`
   */
  hookOptions(placeName: string): string[] {
    const place = this.places.get(placeName)
    if (!place) return []
    const options: string[] = []
    if (place.checkedEvery && !place.neverChanges) {
      options.push(`pollingInterval: ${milliseconds(place.checkedEvery)}`)
      if (this.profile.data.pauseHiddenPolling) options.push("skipPollingIfUnfocused: true")
    }
    if (place.freshFor) options.push(`refetchOnMountOrArgChange: ${place.freshFor}`)
    return options
  }

  /**
   * What place `placeName`'s hook options do, in a comment, in the app's words:  `read again every 5 minutes`.
   * - Said as a person would, never as the design says it:  the app's reader never sees the design.
   */
  hookOptionsSaid(placeName: string): string {
    const place = this.places.get(placeName)
    const said: string[] = []
    if (place?.checkedEvery && !place.neverChanges) said.push(`read again every ${durationSaid(place.checkedEvery)}`)
    if (place?.freshFor) said.push(`kept for ${durationSaid(place.freshFor)} before it's read again`)
    return said.join(";  ")
  }

  /**
   * The address of `saved`'s collection, on its place:  `/todos`;  `undefined` when its line doesn't say.
   * - A place of Spell's own that keeps its things itself (a JSON file, this device:  any but a web server) has no
   *   addresses:  each collection is known by its name, `/system-entries`, which the profile maps to where the app
   *   serves it (`PlaceMap.paths`);  unmapped, the export still stops, naming the place.
   */
  collectionPath(saved: ReactSaved): string | undefined {
    const place = this.places.get(saved.place)
    const at = place?.collections.get(plainKey(saved.collection))?.at
    const ownStore = !!place?.kind && place.kind !== "web server"
    return at ?? (this.preview || ownStore ? `/${slugOf(saved.collection)}` : undefined)
  }

  /**
   * Does `saved`'s place give each thing an id:
   * - Spell's own stores do (on this device, a file)
   * - and a collection whose line names its id field (`fields: { id: "login" }`)
   * - `false` for a web server that doesn't say, whose rows may have none
   */
  givesIds(saved: Pick<ReactSaved, "place" | "collection">): boolean {
    const place = this.places.get(saved.place)
    if (!place) return true
    if (place.kind !== "web server") return true
    return !!place.collections.get(plainKey(saved.collection))?.namesId
  }

  /** The name `saved`'s place gives its things' id (`its id is its "ticket_no"`):  `undefined` when it names none. */
  idNamed(saved: Pick<ReactSaved, "place" | "collection">): string | undefined {
    return this.places.get(saved.place)?.collections.get(plainKey(saved.collection))?.idNamed
  }

  /**
   * The key place `placeName`'s lists come wrapped under (`PlaceMap.listsIn`):  `undefined` for a bare list.
   * - `path`, one of its paths, its own when the profile says (`PathMap.listsIn`)
   */
  listsIn(placeName: string, path?: string): string | undefined {
    const map = this.placeMapOf(placeName)
    const mapped = path && map && "paths" in map ? map.paths[path] : undefined
    if (mapped && typeof mapped === "object" && "at" in mapped && mapped.listsIn !== undefined)
      return mapped.listsIn || undefined
    return map?.listsIn
  }

  /**
   * The fields `saved`'s place answers ONE of them for, asked by (`RestCollection.askedBy`:  `forecasts are asked
   * for by their latitude and longitude`), by our names;  `[]` for none.
   */
  askedBy(saved: Pick<ReactSaved, "place" | "collection">): string[] {
    return this.places.get(saved.place)?.collections.get(plainKey(saved.collection))?.askedBy ?? []
  }

  /** Is `saved`'s collection ONE thing at its address, not a list (`the server status lives at "/api/status"`)? */
  isOne(saved: Pick<ReactSaved, "place" | "collection">): boolean {
    return !!this.places.get(saved.place)?.collections.get(plainKey(saved.collection))?.isOne
  }

  /**
   * The fields `saved`'s server filters by (`it filters by user-id`), by our name:  `userId`;
   * and those it's asked for by (`askedBy()`).
   */
  serverFilters(saved: ReactSaved): string[] {
    const collection = this.places.get(saved.place)?.collections.get(plainKey(saved.collection))
    return [...(collection?.filters ?? []), ...(collection?.askedBy ?? [])]
  }

  /** The address of list `field` under a thing of `owner`'s:  `/users/{id}/posts`;  `undefined` for none. */
  listUnderPath(owner: ReactSaved, field: string): string | undefined {
    return this.places.get(owner.place)?.listsUnder.get(plainKey(owner.collection))?.get(field)
  }

  ////////////////
  // ## Endpoints
  ////////////////

  /**
   * The hook reading one thing of `saved` by its id:  `useGetTodoQuery`.
   * - `undefined` when the profile doesn't say where its place is:  `missing()` says what.
   */
  readById(saved: ReactSaved): ReactHook | undefined {
    const path = this.collectionPath(saved)
    const appPath = path && this.appPath(saved.place, path)
    // another site's address:  only a list is read from one so far (`readElsewhere()`)
    if (!appPath || isElsewhere(appPath)) return undefined
    const type = saved.typeName
    const tag = this.tagOf(type)
    // an address holding its id (`/systems/{id}/status`):  the id there, else after it
    const holdsId = /\{[^}]*\}/.test(appPath)
    return this.endpoint({
      kind: "query",
      name: `get${type}`,
      method: "GET",
      path: holdsId ? appPath : `${appPath}/{id}`,
      tag,
      code: [
        `builder.query<${type}, ${this.idType}>({`,
        `  query: (id) => \`${holdsId ? appPath.replace(/\{[^}]*\}/, "${id}") : `${appPath}/\${id}`}\`,`,
        ...this.transformed(saved, "row"),
        `  providesTags: (_result, _error, id) => [{ type: "${tag}", id }]${this.held(saved)}`,
        "})"
      ],
      types: [type],
      returns: { type, list: false }
    })
  }

  /**
   * The hook reading every thing of `saved`, the server filtering by `filters` (each `{ name, type }`, the server's
   * name and its TypeScript type):  `useGetTodosQuery`.
   * - ONE endpoint for every read of the list:  its parameters are every read's filters,
   *   each optional when another read doesn't give it, and `void` allowed when one gives none.
   * - A list its place answers ONE thing of (`isOne()`, `askedBy()`):  that thing, as a list of one, with what it was
   *   asked by (`asked`, each filter's) put in it, as the core reads it;  the app's own endpoint answers the thing
   *   (`ReactHook.one`).
   */
  readList(saved: ReactSaved, filters: Array<{ name: string; type: string; asked?: boolean }>): ReactHook | undefined {
    const path = this.collectionPath(saved)
    const appPath = path && this.appPath(saved.place, path)
    if (!appPath) return undefined
    const type = saved.typeName
    const name = `get${plural(type)}`
    const reads = this.listReads.get(name) ?? []
    reads.push(filters)
    this.listReads.set(name, reads)
    const fields = new Map<string, string>()
    for (const read of reads) for (const it of read) fields.set(it.name, it.type)
    const params = [...fields].map(([field, fieldType]) => {
      const always = reads.every((read) => read.some((it) => it.name === field))
      return `${field}${always ? "" : "?"}: ${fieldType}`
    })
    const paramsType = !params.length
      ? "void"
      : `{ ${params.join("; ")} }${reads.some((read) => !read.length) ? " | void" : ""}`
    const tag = this.tagOf(type)
    const one = this.isOne(saved) || this.askedBy(saved).length > 0
    const listsIn = one ? undefined : this.listsIn(saved.place, path)
    const idNamed = this.idNamed(saved)
    const asked = [...new Set(reads.flatMap((read) => read.filter((it) => it.asked).map((it) => it.name)))]
    const askedAlways = asked.length > 0 && !reads.some((read) => !read.length)
    // another site's address (`https://...`):  read by the browser itself, never with the app's sign-in;  only a
    // list as it comes, or wrapped, or one thing, so far:  any other stops the writer, as a place it can't read
    const elsewhere = isElsewhere(appPath)
    if (elsewhere && (saved.fromWire || asked.length)) return undefined
    const askedIn = asked.map((field) => `${field}: asked.${field}`).join(", ")
    const oneAsList = !one
      ? []
      : !asked.length
        ? [`  transformResponse: (one: ${type}) => [one],`]
        : askedAlways
          ? [`  transformResponse: (one: ${type}, _meta, asked) => [{ ...one, ${askedIn} }],`]
          : [`  transformResponse: (one: ${type}, _meta, asked) => [{ ...one, ...(asked && { ${askedIn} }) }],`]
    const made = this.endpoint({
      kind: "query",
      name,
      method: "GET",
      path: appPath,
      tag,
      code: [
        `builder.query<${type}[], ${paramsType}>({`,
        ...(elsewhere
          ? this.readElsewhere(appPath, params.length > 0, type, listsIn, one)
          : [
              params.length ? `  query: (params) => ({ url: "${appPath}", params }),` : `  query: () => "${appPath}",`,
              ...(listsIn && !saved.fromWire
                ? [`  transformResponse: (page: { ${listsIn}: ${type}[] }) => page.${listsIn},`]
                : []),
              ...(saved.fromWire ? [] : oneAsList),
              ...this.transformed(saved, "rows")
            ]),
        ...(saved.hasNoId
          ? [`  providesTags: [{ type: "${tag}", id: "LIST" }]${this.held(saved)}`]
          : [
              "  providesTags: (result) => [",
              `    { type: "${tag}", id: "LIST" },`,
              idNamed
                ? `    ...(result ?? []).map((it) => ({ type: "${tag}" as const, id: it.${idNamed} }))`
                : `    ...(result ?? []).map(({ id }) => ({ type: "${tag}" as const, id }))`,
              `  ]${this.held(saved)}`
            ]),
        "})"
      ],
      types: [type],
      returns: { type, list: true, every: true }
    })
    // the app's own endpoint answers the whole wrapper, or the one thing:  the page reads the list off it
    if (made.from && one) return { ...made, one }
    return made.from && listsIn ? { ...made, rowsIn: listsIn } : made
  }

  /**
   * The hook reading list `field` under a thing of `owner`'s, its things `item`'s:  `useGetPostCommentsQuery`;
   * `one`, the one thing of its own there (`its profile`, loaded from `/users/{id}/profile`):  `useGetUserProfileQuery`.
   */
  readListUnder(owner: ReactSaved, field: string, item: ReactSaved, one = false): ReactHook | undefined {
    const path = this.listUnderPath(owner, field)
    const appPath = path && this.appPath(owner.place, path)
    // another site's address:  only a list is read from one so far (`readElsewhere()`)
    if (!appPath || isElsewhere(appPath)) return undefined
    const type = item.typeName
    const tag = this.tagOf(type)
    return this.endpoint({
      kind: "query",
      name: `get${owner.typeName}${upperFirst(field)}`,
      method: "GET",
      path: appPath,
      tag,
      code: [
        `builder.query<${type}${one ? "" : "[]"}, ${this.idType}>({`,
        `  query: (id) => \`${appPath.replace("{id}", "${id}")}\`,`,
        one
          ? `  providesTags: (_result, _error, id) => [{ type: "${tag}", id }]${this.held(item)}`
          : `  providesTags: [{ type: "${tag}", id: "LIST" }]${this.held(item)}`,
        "})"
      ],
      types: [type],
      returns: { type, list: !one }
    })
  }

  /**
   * The hook writing a thing of `saved`, as `kind` says:  `useAddTodoMutation`.
   * - Its reads asked again after it (`invalidatesTags`);  for a place that keeps nothing (`keepsNothing()`), its change
   *   put into the reads already made instead (`changesKept()`, written with `apiFile()`).
   */
  write(saved: ReactSaved, kind: WriteKind): ReactHook | undefined {
    const path = this.collectionPath(saved)
    const appPath = path && this.appPath(saved.place, path)
    // another site's address:  never written to from the app (`readElsewhere()`)
    if (!appPath || isElsewhere(appPath)) return undefined
    const type = saved.typeName
    const tag = this.tagOf(type)
    const keepsNothing = this.keepsNothing(saved.place)
    const invalidates = (line: string) => (keepsNothing ? [] : [line])
    const code =
      kind === "add"
        ? [
            `builder.mutation<${type}, Omit<${type}, "id">>({`,
            `  query: (body) => ({ url: "${appPath}", method: "POST", body }),`,
            ...invalidates(`  invalidatesTags: [{ type: "${tag}", id: "LIST" }]`),
            "})"
          ]
        : kind === "update"
          ? [
              `builder.mutation<${type}, Pick<${type}, "id"> & Partial<${type}>>({`,
              `  query: ({ id, ...changes }) => ({ url: \`${appPath}/\${id}\`, method: "PATCH", body: changes }),`,
              ...invalidates(`  invalidatesTags: (_result, _error, { id }) => [{ type: "${tag}", id }]`),
              "})"
            ]
          : /* kind === "remove" */ [
              `builder.mutation<void, ${this.idType}>({`,
              `  query: (id) => ({ url: \`${appPath}/\${id}\`, method: "DELETE" }),`,
              ...invalidates(`  invalidatesTags: [{ type: "${tag}", id: "LIST" }]`),
              "})"
            ]
    return this.endpoint({
      kind: "mutation",
      name: `${kind}${type}`,
      method: WRITE_METHODS[kind],
      path: kind === "add" ? appPath : `${appPath}/{id}`,
      tag,
      code,
      types: [type],
      ...(keepsNothing && { keeps: { kind, type, place: saved.place } })
    })
  }

  /**
   * A write's `onQueryStarted`, for a place that keeps nothing:  once its server answers, its change put into every
   * read of its type already made, with `updateQueryData`, so it stays on screen.
   * - an add:  the new thing onto each list of every thing of its type (`readList()`'s)
   * - a change:  the thing with its id changed, in each list and in its own read (`readById()`'s)
   * - a removal:  the thing with its id taken out of each list
   * - Each list's reads found by what they were asked with (`selectCachedArgsForQuery`).
   * - A write that fails changes nothing.
   */
  protected changesKept(keeps: NonNullable<Endpoint["keeps"]>): string[] {
    const { kind, type, place } = keeps
    const api = `${this.apiName}.util`
    const reads = [...this.endpoints.values()].filter(
      (it) => it.kind === "query" && it.returns?.type === type && (kind !== "add" || it.returns.every)
    )
    if (!reads.length) return []
    const item = lowerFirst(type)
    const change: Record<WriteKind, { list: string; one?: string }> = {
      add: { list: `(${plural(item)}) => {\n  ${plural(item)}.push(added)\n}` },
      update: {
        list: `(${plural(item)}) => {\n  const ${item} = ${plural(item)}.find((it) => it.id === id)\n  if (${item}) Object.assign(${item}, changes)\n}`,
        one: `(${item}) => {\n  Object.assign(${item}, changes)\n}`
      },
      remove: { list: `(${plural(item)}) => ${plural(item)}.filter((it) => it.id !== id)` }
    }
    const dispatched = reads.flatMap((read) => {
      if (!read.returns!.list) {
        const one = change[kind].one
        return one ? [`dispatch(${api}.updateQueryData("${read.name}", id, ${one}))`] : []
      }
      return [
        `for (const args of ${api}.selectCachedArgsForQuery(getState(), "${read.name}"))`,
        `  dispatch(${api}.updateQueryData("${read.name}", args, ${change[kind].list.replaceAll("\n", "\n  ")}))`
      ]
    })
    if (!dispatched.length) return []
    const given = kind === "add" ? "_body" : kind === "update" ? "{ id, ...changes }" : "id"
    const answered = kind === "add" ? "const { data: added } = await queryFulfilled" : "await queryFulfilled"
    const name = place.split("#").pop()!
    return [
      `  // ${name} keeps nothing:  the change goes into what was read, never read again`,
      `  async onQueryStarted(${given}, { dispatch, getState, queryFulfilled }) {`,
      "    try {",
      `      ${answered}`,
      ...dispatched.flatMap((line) => line.split("\n").map((it) => `      ${it}`)),
      "    } catch {",
      "      // the write failed:  what was read stays as it was",
      "    }",
      "  }"
    ]
  }

  /**
   * The LAZY hook of `read`, one of `readById()`'s or `readList()`'s:  `useLazyGetTodosQuery`, for a handler to read
   * when it runs (`const [getTodos] = useLazyGetTodosQuery()`, `await getTodos().unwrap()`).
   * - SIDE EFFECT:  notes the api file exports it, when the endpoint is the feature's own
   */
  lazy(read: ReactHook): ReactHook {
    const hook = read.hook.replace(/^use/, "useLazy")
    if (!read.from) this.lazyHooks.add(hook)
    return { hook, ...(read.from && { from: read.from }) }
  }

  /** The lazy hooks a handler reads through (`lazy()`):  the api file exports them too. */
  private readonly lazyHooks = new Set<string>()

  /**
   * Its `transformResponse`, when its things come from their place in another shape (`ReactSaved.fromWire`):
   * one thing, `"row"`, or a list, `"rows"`;  none when they don't.
   * - SIDE EFFECT:  notes the api file needs `listByCode()`
   */
  private transformed(saved: ReactSaved, read: "row" | "rows"): string[] {
    if (!saved.fromWire) return []
    this.needsListByCode = true
    const type = saved.typeName
    return read === "row"
      ? [`  transformResponse: (row: ${type}) => (${saved.fromWire})(row),`]
      : [`  transformResponse: (rows: ${type}[]) => rows.map(${saved.fromWire}),`]
  }

  /**
   * A read of another site's address (`https://...`), in place of `query` and `transformResponse`:  through a
   * `fetchBaseQuery()` of its own (`ELSEWHERE`), which sends none of the app's headers (its sign-in):
   * `queryFn: async (_params, api, extra) => { const answer = await elsewhere("https://...", api, extra); ... }`.
   * - `listsIn`:  its list under that key;  `one`:  one thing, as a list of one;  else the list as it comes
   */
  private readElsewhere(url: string, takesParams: boolean, type: string, listsIn: string | undefined, one: boolean): string[] {
    this.readsElsewhere = true
    const data = listsIn
      ? `(answer.data as { ${listsIn}: ${type}[] }).${listsIn}`
      : one
        ? `[answer.data as ${type}]`
        : `answer.data as ${type}[]`
    return [
      `  queryFn: async (${takesParams ? "params" : "_params"}, api, extra) => {`,
      `    const answer = await elsewhere(${takesParams ? `{ url: "${url}", params }` : `"${url}"`}, api, extra)`,
      `    return answer.error ? { error: answer.error } : { data: ${data} }`,
      "  },"
    ]
  }

  /** A read of another site's address was written (`readElsewhere()`):  the api file declares `elsewhere`. */
  private readsElsewhere = false

  /** A read's things come by a code (`transformed()`):  the api file writes `listByCode()`. */
  private needsListByCode = false

  /** `keepUnusedDataFor`, when `saved`'s place says how long it holds what it read. */
  private held(saved: ReactSaved): string {
    const place = this.places.get(saved.place)
    const seconds = place?.neverChanges ? NEVER_CHANGES_HOLD : place?.holdFor
    return seconds ? `,\n  keepUnusedDataFor: ${seconds}` : ""
  }

  /** SIDE EFFECT:  notes `endpoint`, unless the app has one for its method and path:  its hook either way. */
  private endpoint(made: Endpoint): ReactHook {
    const endpoint = { ...made, name: this.profile.names?.endpoints?.[made.name] ?? made.name }
    const hook = `use${upperFirst(endpoint.name)}${endpoint.kind === "query" ? "Query" : "Mutation"}`
    const reused = this.existing.find((it) => it.method === endpoint.method && samePath(it.path, endpoint.path))
    if (reused) return { hook: reused.hook, from: reused.from, ...(reused.params && { params: reused.params }) }
    this.endpoints.set(endpoint.name, endpoint)
    this.tagTypes.add(endpoint.tag)
    return { hook }
  }

  ////////////////
  // ## api.ts
  ////////////////

  /** The name of the feature's API object:  `publicServersApi`. */
  get apiName(): string {
    return `${this.feature.replace(/[-_\s]+(\w)/g, (_whole, letter: string) => letter.toUpperCase())}Api`
  }

  /**
   * The feature's `api.ts`:  its endpoints, added to the app's API object, and their hooks;  `undefined` for none.
   * - A tag type the profile doesn't list as the app's (`data.api.tagTypes`) is added here, with `enhanceEndpoints()`,
   *   so the app's own file needs no change.
   * - `typesModule`:  how it imports `types.ts`, `./types`;  `own`:  the app's own types (`data.types`), each's module.
   */
  apiFile(typesModule: string, own = new Map<string, string>()): string | undefined {
    if (!this.endpoints.size) return undefined
    const { object, from, tagTypes = [] } = this.profile.data.api
    // reads first, then writes, each as they were met
    const ordered = [...this.endpoints.values()].sort(
      (a, b) => Number(a.kind === "mutation") - Number(b.kind === "mutation")
    )
    const types = [...new Set(ordered.flatMap((it) => it.types))].sort()
    const newTags = [...this.tagTypes].filter((tag) => !tagTypes.includes(tag)).sort()
    const base = newTags.length
      ? `${object}.enhanceEndpoints({ addTagTypes: [${newTags.map((tag) => `"${tag}"`).join(", ")}] })`
      : object
    const endpoints = ordered.map((endpoint) => {
      const kept = endpoint.keeps ? this.changesKept(endpoint.keeps) : []
      const code = kept.length
        ? [...endpoint.code.slice(0, -2), endpoint.code.at(-2)!.replace(/,?$/, ","), ...kept, endpoint.code.at(-1)!]
        : endpoint.code
      return `    ${endpoint.name}: ${code.join("\n    ")}`
    })
    const hooks = ordered.flatMap((endpoint) => {
      const hook = `use${upperFirst(endpoint.name)}${endpoint.kind === "query" ? "Query" : "Mutation"}`
      const lazy = hook.replace(/^use/, "useLazy")
      return [`  ${hook}`, ...(this.lazyHooks.has(lazy) ? [`  ${lazy}`] : [])]
    })
    const modules = new Map<string, string[]>()
    for (const type of types) {
      const module = own.get(type) ?? typesModule
      modules.set(module, [...(modules.get(module) ?? []), type])
    }
    const typeImports = [...modules]
      .sort(([a], [b]) => Number(a.startsWith(".")) - Number(b.startsWith(".")) || a.localeCompare(b))
      .map(([module, names]) => `import type { ${names.join(", ")} } from "${module}"`)
    return [
      ...(this.readsElsewhere ? ['import { fetchBaseQuery } from "@reduxjs/toolkit/query/react"', ""] : []),
      `import { ${object} } from "${from}"`,
      "",
      ...typeImports,
      "",
      ...(this.readsElsewhere ? [ELSEWHERE, ""] : []),
      `export const ${this.apiName} = ${base}.injectEndpoints({`,
      "  endpoints: (builder) => ({",
      endpoints.join(",\n"),
      "  })",
      "})",
      "",
      `export const {\n${hooks.join(",\n")}\n} = ${this.apiName}`,
      ...(this.needsListByCode ? ["", LIST_BY_CODE] : []),
      ""
    ].join("\n")
  }
}

////////////////
// ## Types
////////////////

/** A place's facts, from its line:  see `ReactData.places`. */
export type ReactPlace = {
  /** Its name:  `@spell/examples/PublicServers#jsonplaceholder`. */
  name: string
  /** `check it every 30 seconds`, in seconds. */
  checkedEvery?: number
  /** `it is fresh for 30 seconds`, in seconds. */
  freshFor?: number
  /** `hold what it read for 5 minutes after nothing uses it`, in seconds. */
  holdFor?: number
  /** `it never changes`. */
  neverChanges?: boolean
  /** Its kind:  `web server`, `json file`. */
  kind?: string
  /** What it calls how many it gives at a time, when its line says:  `limit` (`asked for with "limit" and "offset"`). */
  sizeAskedWith?: string
  /**
   * Each collection, by its name without case or underscores (`jsonplaceholderusers`):  its address, its server filters,
   * whether its line names its things' id field (`idNamed`:  as what, `ticket_no`), what it's asked for by
   * (`askedBy`), and whether it's one thing at its address (`isOne`).
   */
  collections: Map<
    string,
    { at?: string; filters: string[]; namesId?: boolean; idNamed?: string; askedBy?: string[]; isOne?: boolean }
  >
  /** The lists under a thing of each collection, by field:  `posts` => `/users/{id}/posts`. */
  listsUnder: Map<string, Map<string, string>>
}

/** A type saved in a place, as the writer hands it over. */
export type ReactSaved = {
  /** Its place's name. */
  place: string
  /** Its collection there. */
  collection: string
  /** Its TypeScript name:  `Todo`. */
  typeName: string
  /**
   * How a thing of it is read from what its place sends, when that differs:
   * `(row: Country) => ({ ...row, currencies: listByCode(row.currencies, "code") })`,
   * a list of things by a code sent as a map, `"currencies": { "EUR": { ... } }`, as the core reads it.
   */
  fromWire?: string
  /** Its things have no id:  read only, from a server that sends none (REST Countries' countries). */
  hasNoId?: boolean
}

/**
 * One of the app's own endpoints, reused when a read or write has its method and path:
 * `ReactWriter.exportProject()`'s `endpoints`, which the export command finds in the app's API files.
 */
export type ReactEndpoint = {
  /** Its method. */
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  /** Its path, on the app's server, a parameter as `{id}` or `:id`:  `/todos/{id}`. */
  path: string
  /** Its hook:  `useGetTodoQuery`. */
  hook: string
  /** The module the hook comes from, as a page imports it:  `@/services/api`. */
  from: string
  /**
   * Each value it sends its server under a name of the server's, by the name it's handed it under, when they differ
   * (`params: { owner_id: ownerId }`):  `{ owner_id: "ownerId" }`.
   */
  params?: Record<string, string>
}

/** A hook for an endpoint:  `from` when it's the app's own, else the feature's `api.ts`. */
export type ReactHook = {
  hook: string
  from?: string
  /** One of the app's own, answering its list wrapped:  the key the things are under (`PlaceMap.listsIn`). */
  rowsIn?: string
  /** One of the app's own, handed its server's values under names of its own:  `ReactEndpoint.params`. */
  params?: Record<string, string>
  /** One of the app's own, answering ONE thing for a list (`ReactData.isOne()`):  the page reads it as a list of one. */
  one?: boolean
}

/** An endpoint the feature's `api.ts` writes. */
type Endpoint = {
  /** Its kind. */
  kind: EndpointKind
  /** Its name:  `getTodos`. */
  name: string
  /** Its method. */
  method: ReactEndpoint["method"]
  /** Its path on the app's server, a parameter as `{id}`. */
  path: string
  /** The tag type it provides or invalidates. */
  tag: string
  /** Its `builder.query(...)` or `builder.mutation(...)`, line by line. */
  code: string[]
  /** The types of `types.ts` it names. */
  types: string[]
  /** A read's things:  their type, a list or one, and a list of every thing of the type (`readList()`'s). */
  returns?: { type: string; list: boolean; every?: boolean }
  /** A write to a place that keeps nothing:  its change kept in the reads made (`ReactData.changesKept()`). */
  keeps?: { kind: WriteKind; type: string; place: string }
}

////////////////
// ## Helpers
////////////////

/**
 * `listByCode()`, as an api file writes it:  a map by a code, as a place sends it, read as the list of things it makes,
 * as the core reads one (its `rowsOfMapByKey()`).
 */
const LIST_BY_CODE = `/**
 * A list of things sent as a map by their code (\`"currencies": { "EUR": { "name": "Euro" } }\`):  each thing with its code.
 * - \`key\`:  the field its code goes in;  \`only\`:  the one other field, for a map of plain values (\`{ "fra": "French" }\`)
 * - typed as the list it's read as:  what came is only that once it's been through here
 */
function listByCode<T>(map: T[] | undefined, key: string, only?: string): T[] {
  if (Array.isArray(map)) return map as T[]
  if (!map || typeof map !== "object") return []
  return Object.entries(map).map(([code, held]) =>
    held && typeof held === "object"
      ? ({ [key]: code, ...held } as T)
      : ({ [key]: code, ...(only && { [only]: held }) } as T)
  )
}`

/** An object literal's entries, each property's name and value. */
function entriesOf(object: P.ASTObjectLiteral): Array<[string, P.ASTExpression | undefined]> {
  return (object.properties ?? [])
    .filter((it): it is P.ASTObjectLiteralProperty => it instanceof P.ASTObjectLiteralProperty)
    .map((it) => [it.property.value, it.value && unwrapped(it.value)])
}

/** The number `node` writes out, if it does. */
function numberOf(node: P.ASTExpression | undefined): number | undefined {
  return node instanceof P.ASTNumericLiteral ? node.value : undefined
}

/** The texts a list written out holds (`["userId"]`, a list literal or expression);  none for anything else. */
function textsOf(list: P.ASTExpression | undefined): string[] {
  const items = (list as { items?: unknown } | undefined)?.items
  if (!Array.isArray(items)) return []
  return (items as Array<P.ASTExpression | undefined>).flatMap((item) => {
    const inner = item && unwrapped(item as P.ASTExpression)
    if (!(inner instanceof P.ASTStringLiteral)) return []
    return [inner.quote ? inner.value : (JSON.parse(inner.value) as string)]
  })
}

/** A collection's name without case or underscores:  `jsonplaceholder_users` and `jsonplaceholderUsers` match. */
function plainKey(name: string): string {
  return name.replace(/_/g, "").toLowerCase()
}

/** `seconds` as milliseconds, written as a person does:  `30_000`. */
function milliseconds(seconds: number): string {
  return String(seconds * 1000).replace(/\B(?=(\d{3})+$)/g, "_")
}

/** Do two paths match, their parameters aside (`{id}`, `:id`), and a trailing `/`? */
function samePath(a: string, b: string): boolean {
  const plain = (path: string) =>
    path
      .replace(/\{[^}]*\}|:\w+/g, "{}")
      .replace(/\/$/, "")
      .toLowerCase()
  return plain(a) === plain(b)
}

/** `name`, more than one:  `Todos`, `Companies`, `Addresses`. */
export function plural(name: string): string {
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`
  if (/(?:s|x|z|ch|sh)$/i.test(name)) return `${name}es`
  return `${name}s`
}

/** `name` with its first letter a capital. */
function upperFirst(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** `name` with its first letter small:  `Todo` => `todo`. */
function lowerFirst(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1)
}

/** `name` as an address's part:  `my_tasks` => `my-tasks`. */
function slugOf(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
}

/** `seconds` as a person says it:  `30 seconds`, `5 minutes`, `an hour`, `2 hours`. */
function durationSaid(seconds: number): string {
  const [many, unit] =
    seconds % 3600 === 0
      ? [seconds / 3600, "hour"]
      : seconds % 60 === 0
        ? [seconds / 60, "minute"]
        : [seconds, "second"]
  return many === 1 ? `${unit === "hour" ? "an" : "a"} ${unit}` : `${many} ${unit}s`
}

/** Is `appPath` another site's whole address (`https://status.example.com/api/status`), not a path on the app's server? */
export function isElsewhere(appPath: string): boolean {
  return /^https?:\/\//.test(appPath)
}

/** What reads another site's address (`ReactData.readElsewhere()`):  the browser's own request, none of the app's headers. */
const ELSEWHERE = `// another site's address:  read by the browser itself, with none of the app's headers (its sign-in)
const elsewhere = fetchBaseQuery()`
