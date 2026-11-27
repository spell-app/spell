/**
 * What a page keeps in its address's `?...` part, and how each value reads there (epic `data-explorer` P4):
 * `it has a Lab Screen at "/data/lab/:collection?{?order,searches}"` =>
 * `/data/lab/measurements?order=-created-at&name=sky`.
 * - A SORT (`its "order" is a sort:  created at, newest first`):  its words, lower case with dashes, a `-` before it
 *   when it's newest first:  `order=-created-at`.
 * - A SEARCH (`its "searches" is a search`):  a part for each property searched, by its words with dashes, holding
 *   its text:  `name=sky&job-name=cal`.  So it takes every part the pattern doesn't name for something else.
 * - Text, a number, a choice:  as it is, `tab=grid`.
 * - A value at its starting value is left out, as a `:tab?` is (`SiteBase.writeParams()`).
 * - `theme` and `scheme` are Spell UI's theme menu's, read from any address (`RESERVED_QUERY_PARTS`):  a site's
 *   own parts never use them.
 * - Imports only the core's own files:  `SiteBase` uses it.
 */
import { isPageSort, type PageSort } from "./collection-other"
import { core } from "./core"

/**
 * A search a page holds, as `its "searches" is a search` makes one:  a text to look for, by property, frozen.
 * - Its shape is the table's search's (`core.search()`, epic `data-explorer` P3):  read by its shape here, so the
 *   address needs nothing else of it.
 */
export type AddressSearch = { readonly texts: Readonly<Record<string, string>> }

/** Is `value` a search a page holds:  its texts by property? */
export function isAddressSearch(value: unknown): value is AddressSearch {
  const texts = (value as AddressSearch | null | undefined)?.texts
  return typeof value === "object" && value !== null && typeof texts === "object" && texts !== null
}

/**
 * What `value`, a page's property, writes in the address's `?...` part:
 * - a sort:  `-created-at`;  a search:  its texts by their words with dashes, `{ "job-name": "cal" }`;
 * - text, a number or a choice:  as it is;  anything else:  nothing (left out).
 */
export function addressPartOf(value: unknown): string | number | boolean | Record<string, string> | undefined {
  if (isPageSort(value)) return `${value.descending ? "-" : ""}${dashed(value.by)}`
  if (isAddressSearch(value)) {
    const entries = Object.entries(value.texts).filter(([, text]) => `${text}`.trim() !== "")
    return Object.fromEntries(entries.map(([key, text]) => [dashed(key), `${text}`]))
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value
  return undefined
}

/** Do `a` and `b` write the same in an address (`addressPartOf()`)?  Two sorts by the same words the same way do. */
export function sameInAddress(a: unknown, b: unknown): boolean {
  return JSON.stringify(addressPartOf(a) ?? "") === JSON.stringify(addressPartOf(b) ?? "")
}

/**
 * The value a page's property takes from the address, by the kind its `starting` value is:
 * - a sort:  `own`, `-created-at`, as a sort by `created at`, newest first
 * - a search:  `rest`, the parts no other property names, each a property's text
 * - a number:  `own` as a number;  anything else:  `own` as it is
 * - nothing in the address for it:  `starting`
 */
export function valueFromAddress(starting: unknown, own: string | undefined, rest: [string, string][]): unknown {
  if (isAddressSearch(starting)) {
    if (!rest.length) return starting
    return Object.freeze({ texts: Object.freeze(Object.fromEntries(rest.map(([key, text]) => [spaced(key), text]))) })
  }
  if (own === undefined || own === "") return starting
  if (isPageSort(starting)) return sortFrom(own)
  if (typeof starting === "number") {
    const number = Number(own)
    return Number.isNaN(number) ? starting : number
  }
  return own
}

/** The sort `text` names in an address:  `-created-at` => by `created at`, newest first. */
function sortFrom(text: string): PageSort {
  const descending = text.startsWith("-")
  return core.sort(spaced(descending ? text.slice(1) : text), descending)
}

/** `words` as an address writes them:  lower case, a dash for each space:  `Created At` => `created-at`. */
function dashed(words: string): string {
  return words.trim().toLowerCase().replace(/\s+/g, "-")
}

/** An address's `key` back in words:  `created-at` => `created at`. */
function spaced(key: string): string {
  return key.replace(/-/g, " ")
}
