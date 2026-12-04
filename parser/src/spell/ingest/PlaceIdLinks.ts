import { P } from "spell/parser/parser"
import type { CollectionDescription, FieldDescription } from "./ingest.types"

/**
 * The links loaded by an id a type's lines write, each beside the property holding the id (epic `data-explorer` P7):
 * `its "job id" is required text`, then `its "job" is a job, loaded by job id`.
 * - The id property stays as it is:  no line is removed or renamed, so nothing that reads it changes.
 * - Whose id a field holds, from the first hint that says:
 *   1. a read found it:  some row's value is the name a collection was read by (`idOf`, `findIdLinks()`)
 *   2. its name:  a collection's id is a field of that name, `job_id`, or the end of it, `origin_job_id`;
 *      when several collections' ids have that name (a job session's and a traversal's are both `session_id`),
 *      the closest name wins (`closest()`)
 *      - but when the link's words are a collection's own type (`order item id`, an `order item`), that collection
 *        wins over the end of the name (`item_id`, an item's);  and when its id has another name (`line_id`), no
 *        link at all, rather than the wrong one (data-explorer I6)
 *   3. its description:  the collection a filter of that name takes its values from (`asksFrom`), unless that
 *      collection's things hold a field of that name that isn't their id (the values are that field's, not ids)
 * - None for a reference whose kind changes row by row (`entity_kind` beside `entity_id`):  no one type to read.
 * - None where the link's words are taken by another field, or its id's words can't follow `loaded by`.
 * - Only a collection's own fields, not those of a type inside a row.
 */
export function idLinksOf(
  collection: CollectionDescription,
  collections: Readonly<Record<string, CollectionDescription>>,
  isWritten: (field: string, about: FieldDescription) => boolean
): Map<string, IdLink> {
  const links = new Map<string, IdLink>()
  const taken = new Set(Object.values(collection.fields).map(({ words }) => words))
  for (const [field, about] of Object.entries(collection.fields)) {
    if (!isWritten(field, about) || !ID_KINDS.has(about.type) || about.linksTo || about.inside) continue
    if (about.wordsInQuotes || !PLAIN_WORDS.test(about.words) || isKindChanging(field, collection.fields)) continue
    const target = targetOf(field, about, collection, collections)
    if (target === undefined) continue
    const base = about.words.replace(ID_WORDS, "")
    const isList = about.type === "list of text" || about.type === "list of numbers"
    const words = isList ? P.pluralize(base) : base
    if (base === about.words || taken.has(words)) continue
    taken.add(words)
    links.set(field, { words, target, isList })
  }
  return links
}

/** A link loaded by an id:  its words, the collection it reads, and whether it holds many. */
export type IdLink = {
  /** what it's called:  `job`, `authors` */
  words: string
  /** the collection whose thing it reads */
  target: string
  /** its id property holds a list of ids:  it's a list of things */
  isList: boolean
}

/** What a field holding an id is. */
const ID_KINDS: ReadonlySet<FieldDescription["type"]> = new Set(["text", "number", "list of text", "list of numbers"])

/** The words that end a field's that holds an id:  `job id`, `author keys`. */
const ID_WORDS = / (?:keys?|ids?)$/

/** Words `loaded by` can name:  plain words and digits, nothing a line would stop at. */
const PLAIN_WORDS = /^[\p{L}\d]+(?: [\p{L}\d]+)*$/u

/** A field name that holds an id, and what's before it:  `origin_job_id` => `origin_job`, `authorKeys` => `author`. */
const ID_NAME = /^(.+?)[_-]?(?:ids?|keys?|Ids?|Keys?)$/

/** A collection's id that names what it's of:  `job_id`, `session_id`;  never a bare `id`, `key`, `name` or `guid`. */
const NAMED_ID = /^.+(?:[_-](?:id|key)|Id|Key)$/

/**
 * Is `field` one half of a reference whose kind changes row by row:  `entity_id`, beside `entity_kind` or
 * `entity_type`?
 */
function isKindChanging(field: string, fields: Readonly<Record<string, FieldDescription>>): boolean {
  const before = ID_NAME.exec(field)?.[1]
  if (!before) return false
  return Object.keys(fields).some((other) => KIND_OF.test(other) && other.replace(KIND_OF, "") === before)
}

/** A field naming the kind of what another holds the id of:  `entity_kind`, `target_type`. */
const KIND_OF = /[_-]?(?:kind|type|Kind|Type)$/

/** The collection whose thing `field` holds the id of, by the first hint that says:  see `idLinksOf()`. */
function targetOf(
  field: string,
  about: FieldDescription,
  collection: CollectionDescription,
  collections: Readonly<Record<string, CollectionDescription>>
): string | undefined {
  const isShown = (name: string | undefined) => name !== undefined && !!collections[name] && !collections[name].leftOut
  if (isShown(about.idOf)) return about.idOf
  const one = about.type.startsWith("list of") ? field.replace(/s$/, "") : field
  // the link's words are a collection's own type:  that one, or none;  never another's id the name ends in
  const words = about.words.replace(ID_WORDS, "")
  const named = Object.entries(collections).find(([, other]) => other.type === words && !other.leftOut)
  if (named) {
    const [name, { idField }] = named
    const isItsId =
      !!idField &&
      NAMED_ID.test(idField) &&
      (one === idField || one.endsWith(`_${idField}`) || one.endsWith(`-${idField}`))
    // its own id is no link
    return isItsId && !(named[1] === collection && one === idField) ? name : undefined
  }
  const claiming = Object.entries(collections).filter(([, other]) => {
    const { idField } = other
    if (other.leftOut || !idField || !NAMED_ID.test(idField)) return false
    // its own id is no link:  a search result's `device_id`
    if (other === collection && one === idField) return false
    return one === idField || one.endsWith(`_${idField}`) || one.endsWith(`-${idField}`)
  })
  const byName = closest(claiming, about.words.replace(ID_WORDS, ""), collection.type)
  if (byName !== undefined) return byName
  const asked = collection.asksFrom?.[field]
  const [name, from] = Object.entries(collections).find(([, other]) => other.at === asked && !other.leftOut) ?? []
  // what's asked by is a field its things hold, other than their id:  a public asset's `asset_id`, not its tag
  if (!from || (field in from.fields && field !== from.idField)) return undefined
  return name
}

/**
 * The one of `claiming` whose type's name is closest to `words`, the field's (`session`), then to `owner`, its type's
 * (`job`):  a job's `session_id` is a `job session`'s, not a `traversal`'s.
 * - Most words shared with the field's, then with its type's, then fewest words not shared.
 * - Two still alike:  `undefined`, no link;  never a coin toss.
 */
function closest(
  claiming: ReadonlyArray<readonly [string, CollectionDescription]>,
  words: string,
  owner: string
): string | undefined {
  if (claiming.length <= 1) return claiming[0]?.[0]
  const fieldWords = new Set(words.split(" "))
  const ownerWords = new Set(owner.split(" "))
  const scored = claiming.map(([name, { type }]) => {
    const typeWords = type.split(" ")
    const shared = typeWords.filter((word) => fieldWords.has(word)).length
    const withOwner = typeWords.filter((word) => ownerWords.has(word)).length
    return { name, score: [shared, withOwner, -(typeWords.length - shared)] }
  })
  const order = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
    b.score[0]! - a.score[0]! || b.score[1]! - a.score[1]! || b.score[2]! - a.score[2]!
  scored.sort(order)
  return order(scored[0]!, scored[1]!) === 0 ? undefined : scored[0]!.name
}
