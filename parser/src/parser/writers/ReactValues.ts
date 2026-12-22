/**
 * Spell's VALUE HELPERS as plain TypeScript, for the React writer (`ReactWriter`):
 * each `core` helper a compiled project calls to work out a value, written the way a React developer would.
 * - e.g. `core.includes(name, search)` on text is `name.toLocaleLowerCase().includes(search.toLocaleLowerCase())`:
 *   Spell's `includes` ignores capitals, so the written code does too.
 * - Each keeps what Spell means, where plain TypeScript would mean something else:
 *   - lists count from 1:  the writer hands these indexes, from 0, already (`ReactWriter.index()`)
 *   - text's `includes`, `starts with` and `ends with` ignore capitals
 *   - `x or "-"` skips empty text too:  `||`, never `??` (`ReactWriter`'s, not here)
 * - Its test (`ReactValues.test.ts`) runs each written form against the core's own helper, on the same values.
 * - A helper not here (nor written by the writer itself) is on React's not-ported list, `reactNotPortedYet.json5`:
 *   an export that needs one stops, naming it.
 * - Pure:  text in, text out.  Imports nothing, knows no AST.
 */

/**
 * One helper, written:  `values` are its arguments as TypeScript, `kinds` what each is, as the writer knows it
 * (`"text"`, `"number"`, `"list"`, `"array"`, a type's name, or `undefined` when it can't tell).
 * - `undefined`:  it can't be written for these, e.g. `includes` on something that may be text or a list.
 */
export type ValueHelper = (values: string[], kinds: Array<string | undefined>) => string | undefined

/** Is `kind` a list, as the writer says it:  spell's `List` or a plain array, both arrays in React. */
function isListKind(kind: string | undefined): boolean {
  return kind === "list" || kind === "array"
}

/** `value` ready for a `.` after it:  in parentheses unless it's a name, a member chain, a call or a literal. */
export function tight(value: string): string {
  return /^(?:[\w$]+|"[^"]*"|\[[^\]]*\])(?:\??\.[\w$]+|\[[^\]]*\]|\((?:[^()]|\([^()]*\))*\))*$/.test(value)
    ? value
    : `(${value})`
}

/** `value` as a `Date`'s time, for comparing:  dates are text on the wire, a `Date` once made here. */
function timeOf(value: string): string {
  return `new Date(${value}).getTime()`
}

/** Is `kind` a type of the project's, by name (`Format`), not one of the plain kinds the writer names? */
function isTypeName(kind: string | undefined): boolean {
  return !!kind && /^[A-Z]/.test(kind) && !["Date", "Object", "List", "Array"].includes(kind)
}

/** Text in `how` (`toLocaleUpperCase`) case:  a type of the project's may hold nothing, which is no text. */
function caseOf(how: string): ValueHelper {
  return ([text], [kind]) =>
    !text
      ? undefined
      : kind === "text" || kind === undefined
        ? `${tight(text)}.${how}()`
        : isTypeName(kind)
          ? `(${text} ?? "").${how}()`
          : undefined
}

/** A text search, `how` to compare (`includes`, `startsWith` ...), capitals ignored. */
function textSearch(how: string): ValueHelper {
  return ([text, looking], [kind]) =>
    kind === "text" && text && looking
      ? `${tight(text)}.toLocaleLowerCase().${how}(${tight(looking)}.toLocaleLowerCase())`
      : undefined
}

/** A text search, `how` to compare, capitals counting. */
function exactSearch(how: string): ValueHelper {
  return ([text, looking], [kind]) =>
    kind === "text" && text && looking ? `${tight(text)}.${how}(${looking})` : undefined
}

/** A list's own method, `method`, taking the rest of `values` (one function, for a loop). */
function listMethod(method: string, count = 1): ValueHelper {
  return ([list, ...rest], [kind]) =>
    list && isListKind(kind) && rest.length === count ? `${tight(list)}.${method}(${rest.join(", ")})` : undefined
}

/** A date's part, `getter` (`getFullYear`), plus `add` (`getMonth()` counts from 0). */
function datePart(getter: string, add = ""): ValueHelper {
  return ([date]) => (date ? `new Date(${date}).${getter}()${add}` : undefined)
}

/** A date's word, `options` for `Intl` (`{ month: "long" }`):  the name of its month or weekday, in the app's locale. */
function dateWord(options: Record<string, string>): ValueHelper {
  return ([date]) => (date ? `new Date(${date}).toLocaleString(undefined, ${objectLiteral(options)})` : undefined)
}

/** `options` as an object written out:  `{ month: "long" }`. */
function objectLiteral(options: Record<string, string>): string {
  return `{ ${Object.entries(options)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join(", ")} }`
}

/**
 * A list's loop that waits for each item in Spell, `method` here:  Spell marks its function `async` though nothing in
 * it waits once data is plain objects, so one with no `await` is written plain, with no `async`.
 * - Not written for a function that does wait (`await`):  React has none to wait for in turn.
 */
function sequential(method: string): ValueHelper {
  return ([list, callback], [kind]) => {
    if (!list || !callback || !isListKind(kind) || /\bawait\b/.test(callback)) return undefined
    return `${tight(list)}.${method}(${callback.replace(/^async /, "")})`
  }
}

/** Does function `callback`, as written, take the position too (`(card, position) => ...`)?  The writer hands those over from 1. */
function takesPosition(callback: string): boolean {
  return /^\(?\s*[\w$]+\s*,/.test(callback)
}

/** The `Intl` options of each of Spell's date styles React writes (`dateAs`), as the core's `DATE_STYLES` (`string.ts`). */
const DATE_STYLE_OPTIONS: Readonly<Record<string, string>> = {
  plain: `{ dateStyle: "long" }`,
  long: `{ dateStyle: "full" }`,
  abbreviated: `{ weekday: "short", month: "short", day: "numeric", year: "numeric" }`,
  "short time": `{ hour: "numeric", minute: "2-digit" }`,
  "long time": `{ hour: "numeric", minute: "2-digit", second: "2-digit" }`,
  "date and time": `{ year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }`,
  timestamp: "iso"
}

/** Milliseconds in each unit `pauseFor` takes, as the core's `TIME_UNITS_MAP` (`ui.ts`). */
const PAUSE_UNITS: Readonly<Record<string, number>> = {
  millisecond: 1,
  milliseconds: 1,
  msec: 1,
  second: 1000,
  seconds: 1000,
  sec: 1000,
  minute: 60_000,
  minutes: 60_000,
  hour: 3_600_000,
  hours: 3_600_000,
  day: 86_400_000,
  days: 86_400_000
}

/**
 * Each value helper React writes, by the core's name.
 * - The core's own:  `parser/src/core/` (`collection-other.ts`, `string.ts`, `dates.ts`, `core.ts`).
 * - NOT here:  ones the writer itself writes from the tree, `isDefined` and rounding (`JSWriter.coreCall()`),
 *   and `now` (`ReactWriter`'s).
 */
export const VALUE_HELPERS: Readonly<Record<string, ValueHelper>> = {
  ////////////////
  // ## Lists
  ////////////////

  itemCountOf: ([list]) => (list ? `${tight(list)}.length` : undefined),
  isEmpty: ([value], [kind]) =>
    !value
      ? undefined
      : kind === "text"
        ? `!${tight(value)}`
        : isListKind(kind)
          ? `${tight(value)}.length === 0`
          : undefined,
  // an index from 0, the writer's:  `[0]` for the first, `.at()` for the rest, `-1` the last
  // - a list or text, or what the writer can't tell:  both have `[0]` and `.at()`
  getItemAt: ([list, index], [kind]) =>
    !list || !index || !(isListKind(kind) || kind === "text" || kind === undefined)
      ? undefined
      : index === "0"
        ? `${tight(list)}[0]`
        : `${tight(list)}.at(${index})`,
  includes: ([collection, ...values], [kind]) => {
    if (values.length !== 1) return undefined
    if (isListKind(kind)) return `${tight(collection!)}.includes(${values[0]})`
    return textSearch("includes")([collection!, values[0]!], [kind])
  },
  includesExactly: ([collection, ...values], [kind]) => {
    if (values.length !== 1) return undefined
    if (isListKind(kind)) return `${tight(collection!)}.includes(${values[0]})`
    return exactSearch("includes")([collection!, values[0]!], [kind])
  },
  includesAny: ([list, ...values], [kind]) =>
    list && isListKind(kind) && values.length
      ? `[${values.join(", ")}].some((value) => ${tight(list)}.includes(value))`
      : undefined,
  startsWith: textSearch("startsWith"),
  startsWithExactly: exactSearch("startsWith"),
  endsWith: textSearch("endsWith"),
  endsWithExactly: exactSearch("endsWith"),
  // `items 2 to 4`:  the writer hands `slice()`'s own start and end
  rangeBetween: ([list, start, end], [kind]) =>
    list && start && (isListKind(kind) || kind === "text")
      ? `${tight(list)}.slice(${start}${end === undefined ? "" : `, ${end}`})`
      : undefined,
  // `the first 2 items`:  a start and a count
  rangeStartingAt: ([list, start, count], [kind]) => {
    if (!list || !start || !(isListKind(kind) || kind === "text")) return undefined
    if (count === undefined) return `${tight(list)}.slice(${start})`
    const end =
      /^\d+$/.test(start) && /^\d+$/.test(count) ? String(Number(start) + Number(count)) : `${start} + ${count}`
    return `${tight(list)}.slice(${start}, ${end})`
  },
  firstFew: ([list, count], [kind]) =>
    list && count && isListKind(kind) ? `${tight(list)}.slice(0, ${count})` : undefined,
  filter: listMethod("filter"),
  map: listMethod("map"),
  mapToList: listMethod("map"),
  forEach: listMethod("forEach"),
  all: listMethod("every"),
  any: listMethod("some"),
  itemWhere: listMethod("find"),
  // one picked at random;  none from an empty list
  randomItemOf: ([list], [kind]) =>
    list && isListKind(kind) ? `${tight(list)}[Math.floor(Math.random() * ${tight(list)}.length)]` : undefined,
  totalOf: ([list], [kind]) =>
    list && isListKind(kind) ? `${tight(list)}.reduce((total, n) => total + n, 0)` : undefined,
  duplicateList: ([list, ...rest], [kind]) => (list && isListKind(kind) && !rest.length ? `[...${list}]` : undefined),
  // a list's items as a new one, or text's characters (by code point, as `getItemAt` counts them)
  valuesOf: ([list, ...rest], [kind]) =>
    list && (isListKind(kind) || kind === "text") && !rest.length ? `[...${list}]` : undefined,
  // a list of lists, as one
  mergeLists: ([lists, ...rest], [kind]) =>
    lists && isListKind(kind) && !rest.length ? `${tight(lists)}.flat()` : undefined,
  // one at a time, waiting for each:  React has none to wait for, so a function that waits isn't written
  forEachSequential: sequential("forEach"),
  filterInTurn: sequential("filter"),
  itemWhereInTurn: sequential("find"),
  // what `pick` takes from each item, leaving out each it takes nothing from
  pickFromEach: ([list, pick], [kind]) =>
    list && pick && isListKind(kind) && !takesPosition(pick)
      ? `${tight(list)}.map(${pick}).filter((picked) => picked !== undefined && picked !== null)`
      : undefined,
  shuffled: ([list], [kind]) => (list && isListKind(kind) ? `shuffled(${list})` : undefined),
  randomItemsOf: ([list, count], [kind]) =>
    list && isListKind(kind) ? `shuffled(${list}).slice(0, ${count ?? `${tight(list)}.length`})` : undefined,
  smallestOf: ([list], [kind]) => (list && isListKind(kind) ? `smallestOf(${list})` : undefined),
  largestOf: ([list], [kind]) => (list && isListKind(kind) ? `largestOf(${list})` : undefined),
  // `newest first`:  a sort key read backwards (`sortedBy` reads it)
  descending: ([key]) => (key ? `descending(${key})` : undefined),
  // nothing last;  text in the reader's order, capitals ignored, as Spell sorts
  sortedBy: ([list, key], [kind]) =>
    list && key && isListKind(kind)
      ? `[...${list}].sort((one, other) => compareSortKeys((${key})(one), (${key})(other)))`
      : undefined,
  // a sort Spell waits for each key of:  one that waits for nothing is `sortedBy`'s
  sortedByInTurn: ([list, key], kinds) =>
    key && !/\bawait\b/.test(key) ? VALUE_HELPERS.sortedBy!([list!, key.replace(/^async /, "")], kinds) : undefined,

  ////////////////
  // ## Text
  ////////////////

  // text, what the writer can't tell, or a type of the project's (a choice of words):  nothing is no text
  upperCase: ([text], [kind]) => caseOf("toLocaleUpperCase")([text!], [kind]),
  lowerCase: ([text], [kind]) => caseOf("toLocaleLowerCase")([text!], [kind]),
  // `&` and `&&`:  one text, nothing said as "";  text and numbers as they are, a date said in words as a drawing says it
  joined: ([left, right, separator = '""'], kinds) => {
    if (!left || !right) return undefined
    const part = (value: string, kind: string | undefined) => {
      const literal = /^"((?:[^"\\`$]|\\.)*)"$/.exec(value)
      if (literal) return literal[1]!
      if (kind === "date" || kind === "Date")
        return `\${${tight(value)} ? new Date(${value}).toLocaleString(undefined, ${DATE_STYLE_OPTIONS.plain}) : ""}`
      return kind === "text" || kind === "number" ? `\${${value}}` : `\${${value} ?? ""}`
    }
    const between = part(separator, "text")
    return `\`${part(left, kinds[0])}${between}${part(right, kinds[1])}\``
  },
  // `before " "`:  the mark found with capitals ignored;  the whole text when it isn't there
  textBefore: ([text, mark, ...options], [kind]) =>
    text && mark && !options.length && kind === "text" ? `textBefore(${text}, ${mark})` : undefined,
  textAfter: ([text, mark, ...options], [kind]) =>
    text && mark && !options.length && kind === "text" ? `textAfter(${text}, ${mark})` : undefined,
  doubleQuote: ([thing]) => (thing ? `doubleQuote(${thing})` : undefined),
  backTickQuote: ([thing]) => (thing ? `backTickQuote(${thing})` : undefined),
  titleCase: ([text]) => (text ? `titleCase(${text})` : undefined),
  unicode: ([code]) => (code ? `unicode(${code})` : undefined),
  withCommas: ([number], [kind]) =>
    number && kind === "number" ? `${tight(number)}.toLocaleString("en-US")` : undefined,

  ////////////////
  // ## Waiting and talking
  ////////////////

  // `pause for 50 msec`:  a promise that resolves after the time, in milliseconds (units as the core's `TIME_UNITS_MAP`)
  pauseFor: ([amount, units = '"seconds"']) => {
    const times = PAUSE_UNITS[units.replace(/^"|"$/g, "")] ?? (/^"/.test(units) ? 1000 : undefined)
    if (!amount || times === undefined) return undefined
    const ms =
      times === 1
        ? amount
        : /^\d+(?:\.\d+)?$/.test(amount)
          ? String(Number(amount) * times)
          : `${tight(amount)} * ${times}`
    return `new Promise((resolve) => setTimeout(resolve, ${ms}))`
  },
  // `alert "..." titled "..."`:  the browser's own dialog, which has no title:  a title is the message's first line
  // (the app names its own dialog helper in the profile, `OutputProfile.helpers`)
  alert: ([message, given]) => {
    if (!message) return undefined
    // its button's words (`with "Close"`):  the browser's dialog has its own button, so they're left out
    const options = given?.replace(/,? ?okText: "(?:[^"\\]|\\.)*"/, "").replace(/^\{ ?\}$/, "") || undefined
    const title = options && /^\{ ?title: ("(?:[^"\\]|\\.)*") \}$/.exec(options)?.[1]
    if (options && !title && !/^"/.test(options)) return undefined
    if (!title) return `window.alert(${message})`
    const whole = /^"(?:[^"\\]|\\.)*"$/
    return whole.test(message)
      ? `window.alert(${title.slice(0, -1)}\\n\\n${message.slice(1)})`
      : `window.alert(\`\${${title}}\\n\\n\${${message}}\`)`
  },

  ////////////////
  // ## Numbers
  ////////////////

  absoluteValue: ([number]) => (number ? `Math.abs(${number})` : undefined),
  isANumber: ([value]) => (value ? `typeof ${tight(value)} === "number" && !Number.isNaN(${value})` : undefined),
  isAnInteger: ([value]) => (value ? `Number.isInteger(${value})` : undefined),
  // two digits at least, `05`;  anything but a number as it came
  twoDigits: ([number], [kind]) =>
    number && kind === "number"
      ? `${tight(number)} < 0 ? \`-\${String(Math.trunc(-${tight(number)})).padStart(2, "0")}\` : String(Math.trunc(${number})).padStart(2, "0")`
      : undefined,
  // 1 up to `max`, or `min` to `max` either way round
  randomNumber: ([min, max]) => (min ? `randomNumber(${min}${max === undefined ? "" : `, ${max}`})` : undefined),
  random: ([...none]) => (none.length ? undefined : "Math.random()"),
  // nothing, and false, are not truthy;  0 and "" are
  isTruthy: ([value]) => (value ? `isTruthy(${value})` : undefined),
  // from `start` to `end` included, either way round
  getRange: ([start, end]) => (start && end ? `getRange(${start}, ${end})` : undefined),
  countTo: ([count]) => (count ? `Array.from({ length: ${count} }, (_, index) => index + 1)` : undefined),

  ////////////////
  // ## Dates
  ////////////////

  // `as a short time` ...:  the browser's own words for it, in the app's locale;  a style the core picks by the year
  // (`short`) or the person's clock is said as `Intl` says it by default
  dateAs: ([date, style]) => {
    const options = style && DATE_STYLE_OPTIONS[style.replace(/^"|"$/g, "")]
    if (date && style && style.replace(/^"|"$/g, "") === "short") return `shortDate(${date})`
    if (!date || options === undefined) return undefined
    return options === "iso"
      ? `new Date(${date}).toISOString()`
      : `new Date(${date}).toLocaleString(undefined, ${options})`
  },
  isBefore: ([date, other]) => (date && other ? `${timeOf(date)} < ${timeOf(other)}` : undefined),
  isAfter: ([date, other]) => (date && other ? `${timeOf(date)} > ${timeOf(other)}` : undefined),
  yearOf: datePart("getFullYear"),
  shortYearOf: datePart("getFullYear", " % 100"),
  monthOf: dateWord({ month: "long" }),
  shortMonthOf: dateWord({ month: "short" }),
  weekdayOf: dateWord({ weekday: "long" }),
  shortWeekdayOf: dateWord({ weekday: "short" }),
  weekOf: ([date]) => (date ? `weekOf(${date})` : undefined),
  isAM: ([date]) => (date ? `new Date(${date}).getHours() < 12` : undefined),
  isPM: ([date]) => (date ? `new Date(${date}).getHours() >= 12` : undefined),
  todayAt: ([hour, minute]) => (hour ? `todayAt(${hour}${minute === undefined ? "" : `, ${minute}`})` : undefined),
  secondsBetween: ([later, earlier]) =>
    later && earlier ? `(${timeOf(later)} - ${timeOf(earlier)}) / 1000` : undefined,
  isSameDay: ([date, other]) =>
    date && other ? `startOfDay(${date}).getTime() === startOfDay(${other}).getTime()` : undefined,
  startOfDay: ([date]) => (date ? `startOfDay(${date})` : undefined),
  endOfDay: ([date]) => (date ? `endOfDay(${date})` : undefined),
  daysInMonth: ([date]) => (date ? `daysInMonth(${date})` : undefined),
  daysUntil: ([date]) => (date ? `daysBetween(startOfDay(new Date()), startOfDay(${date}))` : undefined),
  daysSince: ([date]) => (date ? `daysBetween(startOfDay(${date}), startOfDay(new Date()))` : undefined),
  dateFrom: ([text]) => (text ? `dateFrom(${text})` : undefined),
  addToDate: ([date, amount, unit]) =>
    date && amount ? `addToDate(${date}, ${amount}${unit === undefined ? "" : `, ${unit}`})` : undefined,
  subtractFromDate: ([date, amount, unit]) =>
    date && amount ? `addToDate(${date}, -${tight(amount)}${unit === undefined ? "" : `, ${unit}`})` : undefined,
  // one part of a duration of seconds:  `days`, `hours`, `minutes` or `seconds`
  durationPartOf: ([seconds, part]) => (seconds && part ? `durationPartOf(${seconds}, ${part})` : undefined),
  // the weekend is Saturday and Sunday, as in most places
  isWeekendDay: ([date]) => (date ? `[0, 6].includes(new Date(${date}).getDay())` : undefined),
  nextWeekend: ([...none]) => (none.length ? undefined : "nextWeekend()"),
  monthNumberOf: datePart("getMonth", " + 1"),
  dayOf: datePart("getDate"),
  hourOf: datePart("getHours"),
  minuteOf: datePart("getMinutes"),
  secondOf: datePart("getSeconds")
}

/**
 * The plain TypeScript a written helper calls, by its name, when it calls one:  written once, into the file that uses it.
 * - `compareSortKeys`, `descending`:  how `sortedBy` orders its keys, `newest first` reading one backwards,
 *   as the core's own (`compareSortKeys()`, `collection-other.ts`).
 * - The others are the core's own, written plain:  each stands alone, so a file holds only the ones it uses.
 * - `textBefore`, `textAfter`:  the core's, finding their mark with capitals ignored (`string.ts`).
 * - `errorMessage`:  `the error` a read's `<failed>` is handed, in words:  a data hook's error is an object.
 */
export const HELPER_FUNCTIONS: Readonly<Record<string, string>> = {
  // what a read that failed says of itself:  its words, an error's message, or the status its server answered
  errorMessage: [
    "function errorMessage(error: unknown): string {",
    '  if (typeof error === "string") return error',
    "  if (error instanceof Error) return error.message",
    '  if (typeof error === "object" && error !== null) {',
    '    if ("error" in error && typeof error.error === "string") return error.error',
    '    if ("message" in error && typeof error.message === "string") return error.message',
    '    if ("status" in error) return String(error.status)',
    "  }",
    "  return String(error)",
    "}"
  ].join("\n"),
  compareSortKeys: [
    "function compareSortKeys(one: unknown, other: unknown): number {",
    "  const backwards = (key: unknown) => typeof key === 'object' && key !== null && 'descending' in key",
    "  if (backwards(one) || backwards(other)) {",
    "    const first = backwards(one) ? (one as { descending: unknown }).descending : one",
    "    const second = backwards(other) ? (other as { descending: unknown }).descending : other",
    "    return first == null || second == null ? compareSortKeys(first, second) : compareSortKeys(second, first)",
    "  }",
    "  if (one == null) return other == null ? 0 : 1",
    "  if (other == null) return -1",
    '  if (typeof one === "string" && typeof other === "string") return one.localeCompare(other, undefined, { sensitivity: "base" })',
    "  return (one as number) < (other as number) ? -1 : (one as number) > (other as number) ? 1 : 0",
    "}"
  ].join("\n"),
  descending: ["function descending(key: unknown) {", "  return { descending: key }", "}"].join("\n"),
  getRange: [
    "function getRange(start: number, end: number): number[] {",
    "  if (typeof start !== 'number' || typeof end !== 'number' || Number.isNaN(start) || Number.isNaN(end)) return []",
    "  const length = Math.floor(Math.abs(end - start)) + 1",
    "  return Array.from({ length }, (_, step) => (start <= end ? start + step : start - step))",
    "}"
  ].join("\n"),
  shuffled: [
    "function shuffled<T>(items: readonly T[]): T[] {",
    "  const result = [...items]",
    "  for (let index = 0; index < result.length; index++) {",
    "    const swap = index + Math.floor(Math.random() * (result.length - index))",
    "    ;[result[index], result[swap]] = [result[swap]!, result[index]!]",
    "  }",
    "  return result",
    "}"
  ].join("\n"),
  smallestOf: [
    "function smallestOf<T extends number | string>(items: readonly T[]): T | undefined {",
    "  return items.reduce<T | undefined>((smallest, next) => (smallest === undefined || next < smallest ? next : smallest), undefined)",
    "}"
  ].join("\n"),
  largestOf: [
    "function largestOf<T extends number | string>(items: readonly T[]): T | undefined {",
    "  return items.reduce<T | undefined>((largest, next) => (largest === undefined || next > largest ? next : largest), undefined)",
    "}"
  ].join("\n"),
  randomNumber: [
    "function randomNumber(min: number, max?: number): number {",
    "  const [low, high] = max === undefined ? [1, min] : [Math.min(min, max), Math.max(min, max)]",
    "  return Math.floor(Math.random() * (high - low + 1)) + low",
    "}"
  ].join("\n"),
  isTruthy: [
    "function isTruthy(value: unknown): boolean {",
    "  return value !== false && value !== null && value !== undefined",
    "}"
  ].join("\n"),
  doubleQuote: [
    "function doubleQuote(thing: unknown): string {",
    '  return typeof thing === "string" && thing.startsWith(\'"\') && thing.endsWith(\'"\') ? thing : `"${thing}"`',
    "}"
  ].join("\n"),
  backTickQuote: [
    "function backTickQuote(thing: unknown): string {",
    '  return typeof thing === "string" && thing.startsWith("`") && thing.endsWith("`") ? thing : `\\`${thing}\\``',
    "}"
  ].join("\n"),
  titleCase: [
    "function titleCase(text: unknown): string {",
    '  if (text === null || text === undefined) return ""',
    "  return `${text}`.replace(/(^|[^\\p{L}\\p{N}_'\u2019])(\\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())",
    "}"
  ].join("\n"),
  unicode: [
    "function unicode(code: unknown): string {",
    "  const point = Number(code)",
    '  return code === null || code === undefined || !Number.isInteger(point) || point < 0 || point > 0x10ffff ? "" : String.fromCodePoint(point)',
    "}"
  ].join("\n"),
  // `as a short date`:  `11/7`, with the year (`11/7/26`) when it isn't this year, in the app's locale
  shortDate: [
    "function shortDate(date: Date | string): string {",
    "  const day = new Date(date)",
    "  const thisYear = day.getFullYear() === new Date().getFullYear()",
    '  return day.toLocaleString(undefined, { month: "numeric", day: "numeric", ...(thisYear ? {} : { year: "2-digit" }) })',
    "}"
  ].join("\n"),
  startOfDay: [
    "function startOfDay(date: Date | string): Date {",
    "  const day = new Date(date)",
    "  return new Date(day.getFullYear(), day.getMonth(), day.getDate())",
    "}"
  ].join("\n"),
  endOfDay: [
    "function endOfDay(date: Date | string): Date {",
    "  const day = new Date(date)",
    "  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999)",
    "}"
  ].join("\n"),
  daysBetween: [
    "function daysBetween(from: Date, to: Date): number {",
    "  return Math.round((to.getTime() - from.getTime()) / 86_400_000)",
    "}"
  ].join("\n"),
  daysInMonth: [
    "function daysInMonth(date: Date | string): number {",
    "  const day = new Date(date)",
    "  return new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate()",
    "}"
  ].join("\n"),
  weekOf: [
    "function weekOf(date: Date | string): number {",
    "  const day = new Date(date)",
    "  const thursday = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 4 - (day.getDay() || 7))",
    "  const yearStart = new Date(thursday.getFullYear(), 0, 1)",
    "  return Math.floor(Math.round((thursday.getTime() - yearStart.getTime()) / 86_400_000) / 7) + 1",
    "}"
  ].join("\n"),
  todayAt: [
    "function todayAt(hour: number, minute = 0): Date {",
    "  const now = new Date()",
    "  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute)",
    "}"
  ].join("\n"),
  dateFrom: [
    "function dateFrom(text: unknown): Date | undefined {",
    "  const date =",
    "    text instanceof Date",
    "      ? text",
    '      : typeof text === "string" || typeof text === "number"',
    '        ? new Date(typeof text === "string" && /^\\d{4}-\\d{2}-\\d{2}$/.test(text.trim()) ? `${text.trim()}T00:00` : text)',
    "        : undefined",
    "  return date && !Number.isNaN(date.getTime()) ? date : undefined",
    "}"
  ].join("\n"),
  addToDate: [
    'function addToDate(date: Date | string, amount: number, unit = "second"): Date {',
    "  const moved = new Date(date)",
    '  if (unit === "day" && Number.isInteger(amount)) moved.setDate(moved.getDate() + amount)',
    "  else {",
    "    const seconds: Record<string, number> = { millisecond: 0.001, tick: 1 / 60, second: 1, minute: 60, hour: 3600, day: 86_400 }",
    "    moved.setTime(moved.getTime() + amount * (seconds[unit] ?? 1) * 1000)",
    "  }",
    "  return moved",
    "}"
  ].join("\n"),
  durationPartOf: [
    "function durationPartOf(seconds: number, part: string): number {",
    "  if (!Number.isFinite(seconds)) return seconds",
    "  const whole = Math.trunc(Math.abs(seconds))",
    "  const size: Record<string, number> = { days: 86_400, hours: 3600, minutes: 60, seconds: 1 }",
    "  const above: Record<string, number> = { days: Infinity, hours: 86_400, minutes: 3600, seconds: 60 }",
    "  const value = Math.floor((whole % above[part]!) / size[part]!)",
    "  return seconds < 0 && value ? -value : value",
    "}"
  ].join("\n"),
  nextWeekend: [
    "function nextWeekend(): Date {",
    "  const now = new Date()",
    "  for (let ahead = 1; ahead <= 7; ahead++) {",
    "    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead)",
    "    if (day.getDay() === 6) return day",
    "  }",
    "  return now",
    "}"
  ].join("\n"),
  textBefore: [
    "function textBefore(text: string, mark: string): string {",
    "  const at = mark ? text.toLocaleLowerCase().indexOf(mark.toLocaleLowerCase()) : -1",
    "  return at < 0 ? text : text.slice(0, at)",
    "}"
  ].join("\n"),
  textAfter: [
    "function textAfter(text: string, mark: string): string {",
    "  const at = mark ? text.toLocaleLowerCase().indexOf(mark.toLocaleLowerCase()) : -1",
    "  return at < 0 ? text : text.slice(at + mark.length)",
    "}"
  ].join("\n")
}

/**
 * Spell's words for a value helper, as a profile may name it (`OutputProfile.helpers`), and the call they compile to:
 * the core helper, and the values it's handed after the first, as written.
 * - e.g. `"as a date and time"` is `core.dateAs(date, "date and time")`:  the app's helper is handed the date alone.
 * - TODO: P4 finishes it -- `"includes, on a search"`, the stand-in's `filterBySearch()`, takes a list, not two values
 */
export const HELPER_WORDS: Readonly<Record<string, { helper: string; given: string[] }>> = {
  "as a date and time": { helper: "dateAs", given: ['"date and time"'] },
  "as a short date": { helper: "dateAs", given: ['"short"'] },
  "as a long date": { helper: "dateAs", given: ['"long"'] },
  "as a short time": { helper: "dateAs", given: ['"short time"'] },
  "with commas": { helper: "withCommas", given: [] }
}
