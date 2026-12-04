/**
 * Address patterns:  the ONE grammar for an address with parameters in it, e.g. `/films/:film`.
 * - The page server's router matches its routes with it (`SRV.compilePattern()`), and a running Spell site matches
 *   its pages' addresses with it (the core's `SiteBase`, epic `mockup` P2):  one matcher, so a pattern means the
 *   same thing in both.
 * - The grammar:
 *   - `/projects/list/:domainId` -- `:name` matches one segment
 *   - `/projects/file/:projectId/:filePath*` -- `:name*` matches the REST of the path, `/`s included
 *   - `/settings/:section?` -- `:name?` may be left out:  `/settings` matches too, with no `section`;  several may
 *     follow one another, `/library/:tab?/:view?`, each filled from the left, as Express does
 *   - `*` (alone, or as the last segment) -- anything;  lands in `params["0"]`
 *   - case-insensitive, and a trailing `/` is optional, as in Express
 *   - `{?order,searches}` at its end (the web's standard form for it, URI Template's) -- the address's `?...` part:
 *     what a page keeps there, by name (epic `data-explorer` P4).  `/data/:collection?{?order,searches}` matches
 *     `/data/measurements?order=-created-at&name=sky`.
 *     - Matching reads only the path:  an address's `?...` and `#...` never stop it matching
 *       (`compilePattern()`);  its parts are read by `queryOf()`.
 *     - Filling writes each named part that has a value, in the order named;  a value that's a record writes each of
 *       its entries as a part of its own, `{ name: "sky" }` => `name=sky` (`filledPattern()`).
 *     - Only the path's parameters are `paramsOf()`'s;  the `?...` part's are `queryParamsOf()`'s.
 * - Browser-safe, and imports nothing:  taken by file, `spell/util/addressPattern`, in no barrel.
 */

/**
 * The `?...` parts Spell UI's theme menu reads from EVERY address (`?theme=glass&scheme=dark`, its
 * `ThemePreference`):  no page's own part may be one of them (epic `data-explorer` P4).
 */
export const RESERVED_QUERY_PARTS: readonly string[] = ["theme", "scheme"]

/** What a matched address's parameters hold, by name:  `{ film: "42" }`. */
export type AddressParams = Record<string, string>

/**
 * A matcher for address `pattern`, e.g. `/projects/file/:projectId/:filePath*`:
 * the parameters if a path matches, else `undefined`.
 * - Each parameter is percent-decoded.
 * - The matcher throws `URIError` when a parameter's encoding is bad:  the router turns that into a 400.
 */
export function compilePattern(pattern: string): (path: string) => AddressParams | undefined {
  const names: string[] = []
  const optional = new Set(optionalParamsOf(pattern))
  pattern = pathOf(pattern)
  let source = ""
  if (pattern === "*") {
    source = "(.*)"
    names.push("0")
  } else {
    for (const segment of withoutTrailingSlash(pattern).split("/").slice(1)) {
      const param = PARAM.exec(segment)
      if (param) {
        names.push(param[1]!)
        source += param[2] === "*" ? "/(.+)" : param[2] === "?" ? "(?:/([^/]+))?" : "/([^/]+)"
      } else if (segment === "*") {
        names.push("0")
        source += "(?:/(.*))?"
      } else source += `/${escaped(segment)}`
    }
  }
  const regex = new RegExp(`^${source}/?$`, "i")
  return (path) => {
    const match = regex.exec(pathOfAddress(path))
    if (!match) return undefined
    const params: AddressParams = {}
    names.forEach((name, i) => {
      const part = match[i + 1]
      // a `:name?` left out has no value at all, as in Express;  `*` with nothing is `""`
      if (part !== undefined || !optional.has(name)) params[name] = decodeURIComponent(part ?? "")
    })
    return params
  }
}

/**
 * `pattern` with its parameters filled from `params`, each encoded:
 * `/films/:film` and `{ film: "a b" }` => `/films/a%20b`.
 * - A `:name*` parameter keeps its `/`s:  each of its parts is encoded on its own.
 * - A `:name?` parameter with no value is left out, its segment and all:  `/settings/:section?` => `/settings`.
 * - A `?...` part, `{?order,searches}`:  each named one with a value, `name=value`;  a record's entries each a part of
 *   their own;  none with a value, no `?` at all.
 *   `/data{?order,searches}` and `{ order: "-created-at", searches: { name: "sky" } }` =>
 *   `/data?order=-created-at&name=sky`.
 * - throws `TypeError`, naming it, when `params` has no value for one of its parameters that can't be left out,
 *   or for a `:name?` left out before one that's filled (`/library/:tab?/:view?` with a view and no tab):  the view
 *   would be read back as the tab
 */
export function filledPattern(pattern: string, params: Readonly<Record<string, AddressValue>> = {}): string {
  let leftOut: string | undefined
  const path =
    pathOf(pattern)
      .split("/")
      .flatMap((segment) => {
        const param = PARAM.exec(segment)
        if (!param) return [segment]
        const value = params[param[1]!]
        if (value === undefined || value === null || value === "") {
          if (param[2] === "?") {
            leftOut ??= param[1]
            return []
          }
          throw new TypeError(`filledPattern():  no value for \`:${param[1]}\` in \`${pattern}\`;  pass one`)
        }
        if (leftOut !== undefined)
          throw new TypeError(
            `filledPattern():  \`:${leftOut}\` left out before \`:${param[1]}\` in \`${pattern}\`;  give it a value`
          )
        if (typeof value === "object")
          throw new TypeError(`filledPattern():  \`:${param[1]}\` is one segment;  only a \`?...\` part takes a record`)
        const text = String(value)
        return [param[2] === "*" ? text.split("/").map(encodeURIComponent).join("/") : encodeURIComponent(text)]
      })
      .join("/") || "/"
  const query = queryParamsOf(pattern).flatMap((name) => queryPartsOf(name, params[name]))
  return query.length ? `${path}?${query.join("&")}` : path
}

/**
 * A value `filledPattern()` fills a parameter with:  text, a number or a choice;  nothing, to leave it out;
 * for a `?...` part, a record of them, each entry a part of its own.
 */
export type AddressValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | Readonly<Record<string, string | number | boolean | null | undefined>>

/** The `?...` parts `value` writes for `name`, each encoded:  none for nothing or `""`;  a record's, one per entry. */
function queryPartsOf(name: string, value: AddressValue): string[] {
  if (value === undefined || value === null || value === "") return []
  if (typeof value !== "object") return [`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`]
  return Object.entries(value).flatMap(([key, each]) => queryPartsOf(key, each))
}

/**
 * The parts of `pattern`'s `?...`, by name, in order:  `/data/:collection?{?order,searches}` => `order`, `searches`.
 * - None without one.
 */
export function queryParamsOf(pattern: string): string[] {
  const names = QUERY.exec(pattern)?.[1] ?? ""
  return names
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
}

/**
 * The `?...` part of `address`, each part decoded, in order, `#...` left out:
 * `/data/measurements?order=-created-at&name=sky#record/7` => `[["order", "-created-at"], ["name", "sky"]]`.
 * - A `+` is a space, as a form writes one;  a part that won't decode is as written.
 */
export function queryOf(address: string): [string, string][] {
  const at = address.indexOf("?")
  if (at < 0) return []
  const query = address.slice(at + 1).replace(/#.*$/s, "")
  return query
    .split("&")
    .filter(Boolean)
    .map((part) => {
      const equals = part.indexOf("=")
      const [key, value] = equals < 0 ? [part, ""] : [part.slice(0, equals), part.slice(equals + 1)]
      return [decodedPart(key), decodedPart(value)]
    })
}

/** `address` without its `?...` and `#...`:  the path a pattern's path matches. */
export function pathOfAddress(address: string): string {
  return address.replace(/[?#].*$/s, "")
}

/** `pattern` without its `{?...}`:  `/data/:collection?{?order}` => `/data/:collection?`. */
function pathOf(pattern: string): string {
  return pattern.replace(QUERY, "")
}

/** A pattern's `?...` part, URI Template's form:  `{?order,searches}`, at its end. */
const QUERY = /\{\?([^}]*)\}$/

/** One `?...` part's `text` decoded, a `+` a space:  as written when it won't decode. */
function decodedPart(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, " "))
  } catch {
    return text
  }
}

/** The parameters `pattern` names, in order:  `/films/:film/people/:person` => `film`, `person`. */
export function paramsOf(pattern: string): string[] {
  return pathOf(pattern)
    .split("/")
    .flatMap((segment) => PARAM.exec(segment)?.[1] ?? [])
}

/** The parameters `pattern` may leave out, `:name?`, in order:  `/library/:tab?/:view?` => `tab`, `view`. */
export function optionalParamsOf(pattern: string): string[] {
  return pathOf(pattern)
    .split("/")
    .flatMap((segment) => {
      const param = PARAM.exec(segment)
      return param?.[2] === "?" ? [param[1]!] : []
    })
}

/** The parameters `pattern` can't be left out without, in order:  `/films/:film/:tab?` => `film`. */
export function requiredParamsOf(pattern: string): string[] {
  return pathOf(pattern)
    .split("/")
    .flatMap((segment) => {
      const param = PARAM.exec(segment)
      return param && param[2] !== "?" ? [param[1]!] : []
    })
}

/**
 * One segment that's a parameter, `:film`, `:rest*` or `:section?`:  its name, and whether it takes the rest (`*`) or
 * may be left out (`?`).
 */
const PARAM = /^:([\p{L}\p{N}_-]+)([*?])?$/u

/** `path` without a trailing `/` (but `/` stays `""`). */
function withoutTrailingSlash(path: string): string {
  return path.endsWith("/") ? path.slice(0, -1) : path
}

/** `text` with every character a regex reads as syntax escaped. */
function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
