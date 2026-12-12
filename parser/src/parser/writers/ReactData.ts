import { P } from "spell/parser/parser"

import { isCoreCall, objectText, unwrapped } from "./jsShapes"
import type { ReactProfile } from "./ReactProfile"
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
  private readonly listReads = new Map<string, Array<Array<{ name: string; type: string }>>>()

  /** Each tag type the endpoints use:  `Todo`. */
  readonly tagTypes = new Set<string>()

  constructor(
    private readonly profile: ReactProfile,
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
        if (key === "collections" && value instanceof P.ASTObjectLiteral) {
          for (const [collection, about] of entriesOf(value)) {
            if (!(about instanceof P.ASTObjectLiteral)) continue
            const at = objectText(about, "at")
            const filters = entriesOf(about).find(([it]) => it === "filters")?.[1]
            const fields = entriesOf(about).find(([it]) => it === "fields")?.[1]
            const namesId = fields instanceof P.ASTObjectLiteral && entriesOf(fields).some(([it]) => it === "id")
            place.collections.set(plainKey(collection), {
              ...(at && { at }),
              filters: textsOf(filters),
              ...(namesId && { namesId })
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
    const map = this.profile.data.places[placeName] ?? this.placeMapLike(placeName)
    if (!map) return this.preview ? `/${slugOf(placeName.split("#").pop()!)}${path}` : undefined
    if ("base" in map) return `${map.base.replace(/\/$/, "")}${path}`
    if ("paths" in map) {
      const mapped = map.paths[path]
      return typeof mapped === "string" ? mapped : undefined
    }
    return undefined
  }

  /** The profile's map of place `placeName`, its name said with spaces or `_`, in any case:  `#rest countries`. */
  private placeMapLike(placeName: string) {
    const said = (name: string) => name.replace(/[_\s]+/g, " ").toLowerCase()
    const key = Object.keys(this.profile.data.places).find((it) => said(it) === said(placeName))
    return key ? this.profile.data.places[key] : undefined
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

  /** What place `placeName`'s hook options stand for, in a comment:  `check it every 30 seconds`. */
  hookOptionsSaid(placeName: string): string {
    const place = this.places.get(placeName)
    const said: string[] = []
    if (place?.checkedEvery && !place.neverChanges) said.push(`"check it every ${place.checkedEvery} seconds"`)
    if (place?.freshFor) said.push(`"it is fresh for ${place.freshFor} seconds"`)
    return said.join(", ")
  }

  /** The address of `saved`'s collection, on its place:  `/todos`;  `undefined` when its line doesn't say. */
  collectionPath(saved: ReactSaved): string | undefined {
    const at = this.places.get(saved.place)?.collections.get(plainKey(saved.collection))?.at
    return at ?? (this.preview ? `/${slugOf(saved.collection)}` : undefined)
  }

  /**
   * Does `saved`'s place give each thing an id:  Spell's own stores do (on this device, a file), and a collection whose
   * line names its id field (`fields: { id: "login" }`);  `false` for a web server that doesn't say, whose rows may
   * have none.
   */
  givesIds(saved: Pick<ReactSaved, "place" | "collection">): boolean {
    const place = this.places.get(saved.place)
    if (!place) return true
    if (place.kind !== "web server") return true
    return !!place.collections.get(plainKey(saved.collection))?.namesId
  }

  /** The fields `saved`'s server filters by (`it filters by user-id`), by our name:  `userId`. */
  serverFilters(saved: ReactSaved): string[] {
    return this.places.get(saved.place)?.collections.get(plainKey(saved.collection))?.filters ?? []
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
    if (!appPath) return undefined
    const type = saved.typeName
    return this.endpoint({
      kind: "query",
      name: `get${type}`,
      method: "GET",
      path: `${appPath}/{id}`,
      tag: type,
      code: [
        `builder.query<${type}, ${this.idType}>({`,
        `  query: (id) => \`${appPath}/\${id}\`,`,
        ...this.transformed(saved, "row"),
        `  providesTags: (_result, _error, id) => [{ type: "${type}", id }]${this.held(saved)}`,
        "})"
      ],
      types: [type]
    })
  }

  /**
   * The hook reading every thing of `saved`, the server filtering by `filters` (each `{ name, type }`, the server's
   * name and its TypeScript type):  `useGetTodosQuery`.
   * - ONE endpoint for every read of the list:  its parameters are every read's filters,
   *   each optional when another read doesn't give it, and `void` allowed when one gives none.
   */
  readList(saved: ReactSaved, filters: Array<{ name: string; type: string }>): ReactHook | undefined {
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
    return this.endpoint({
      kind: "query",
      name,
      method: "GET",
      path: appPath,
      tag: type,
      code: [
        `builder.query<${type}[], ${paramsType}>({`,
        params.length ? `  query: (params) => ({ url: "${appPath}", params }),` : `  query: () => "${appPath}",`,
        ...this.transformed(saved, "rows"),
        ...(saved.hasNoId
          ? [`  providesTags: [{ type: "${type}", id: "LIST" }]${this.held(saved)}`]
          : [
              "  providesTags: (result) => [",
              `    { type: "${type}", id: "LIST" },`,
              `    ...(result ?? []).map(({ id }) => ({ type: "${type}" as const, id }))`,
              `  ]${this.held(saved)}`
            ]),
        "})"
      ],
      types: [type]
    })
  }

  /** The hook reading list `field` under a thing of `owner`'s, its things `item`'s:  `useGetPostCommentsQuery`. */
  readListUnder(owner: ReactSaved, field: string, item: ReactSaved): ReactHook | undefined {
    const path = this.listUnderPath(owner, field)
    const appPath = path && this.appPath(owner.place, path)
    if (!appPath) return undefined
    const type = item.typeName
    return this.endpoint({
      kind: "query",
      name: `get${owner.typeName}${upperFirst(field)}`,
      method: "GET",
      path: appPath,
      tag: type,
      code: [
        `builder.query<${type}[], ${this.idType}>({`,
        `  query: (id) => \`${appPath.replace("{id}", "${id}")}\`,`,
        `  providesTags: [{ type: "${type}", id: "LIST" }]${this.held(item)}`,
        "})"
      ],
      types: [type]
    })
  }

  /** The hook writing a thing of `saved`, as `kind` says:  `useAddTodoMutation`. */
  write(saved: ReactSaved, kind: WriteKind): ReactHook | undefined {
    const path = this.collectionPath(saved)
    const appPath = path && this.appPath(saved.place, path)
    if (!appPath) return undefined
    const type = saved.typeName
    const code =
      kind === "add"
        ? [
            `builder.mutation<${type}, Omit<${type}, "id">>({`,
            `  query: (body) => ({ url: "${appPath}", method: "POST", body }),`,
            `  invalidatesTags: [{ type: "${type}", id: "LIST" }]`,
            "})"
          ]
        : kind === "update"
          ? [
              `builder.mutation<${type}, Pick<${type}, "id"> & Partial<${type}>>({`,
              `  query: ({ id, ...changes }) => ({ url: \`${appPath}/\${id}\`, method: "PATCH", body: changes }),`,
              `  invalidatesTags: (_result, _error, { id }) => [{ type: "${type}", id }]`,
              "})"
            ]
          : /* kind === "remove" */ [
              `builder.mutation<void, ${this.idType}>({`,
              `  query: (id) => ({ url: \`${appPath}/\${id}\`, method: "DELETE" }),`,
              `  invalidatesTags: [{ type: "${type}", id: "LIST" }]`,
              "})"
            ]
    return this.endpoint({
      kind: "mutation",
      name: `${kind}${type}`,
      method: WRITE_METHODS[kind],
      path: kind === "add" ? appPath : `${appPath}/{id}`,
      tag: type,
      code,
      types: [type]
    })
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
    if (reused) return { hook: reused.hook, from: reused.from }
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
   * - `typesModule`:  how it imports `types.ts`, `./types`.
   */
  apiFile(typesModule: string): string | undefined {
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
    const endpoints = ordered.map((endpoint) => `    ${endpoint.name}: ${endpoint.code.join("\n    ")}`)
    const hooks = ordered.flatMap((endpoint) => {
      const hook = `use${upperFirst(endpoint.name)}${endpoint.kind === "query" ? "Query" : "Mutation"}`
      const lazy = hook.replace(/^use/, "useLazy")
      return [`  ${hook}`, ...(this.lazyHooks.has(lazy) ? [`  ${lazy}`] : [])]
    })
    return [
      `import { ${object} } from "${from}"`,
      "",
      `import type { ${types.join(", ")} } from "${typesModule}"`,
      "",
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
  /**
   * Each collection, by its name without case or underscores (`jsonplaceholderusers`):  its address, its server filters,
   * and whether its line names its things' id field.
   */
  collections: Map<string, { at?: string; filters: string[]; namesId?: boolean }>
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
 * One of the app's own endpoints, reused when a read or write has its method and path:  `ReactWriter.exportProject()`'s
 * `endpoints`, which the export command finds in the app's API files.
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
}

/** A hook for an endpoint:  `from` when it's the app's own, else the feature's `api.ts`. */
export type ReactHook = { hook: string; from?: string }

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

/** `name` as an address's part:  `my_tasks` => `my-tasks`. */
function slugOf(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
}
