import { core } from "./core"
import { formatted } from "./dates"
import { defineCoreModule } from "./core.types"

/** Assembled `core` string-utility methods. */
export const stringMethods = defineCoreModule({
  /** Wrap `thing` in double quotes -- no-op if `thing` is already a double-quoted string. */
  doubleQuote(thing: unknown): string {
    if (typeof thing === "string" && thing.startsWith('"') && thing.endsWith('"')) return thing
    return `"${thing}"`
  },
  /**
   * Wrap `thing` in back-ticks -- no-op if `thing` is already a back-ticked string.
   * - Used e.g. by `core.expect()`/`core.echoTestAction()` to quote spell source snippets
   *   for test output.
   */
  backTickQuote(thing: unknown): string {
    if (typeof thing === "string" && thing.startsWith("`") && thing.endsWith("`")) return thing
    return `\`${thing}\``
  },

  /**
   * Stringify and convert to UPPERCASE.
   * - Compiles from spell `{expression} as upper case` / `as uppercase` (see `rules/expressions/AsUppercase.ts`).
   */
  upperCase(string: unknown): string {
    if (string == null) return ""
    return `${string as string}`.toUpperCase()
  },
  /**
   * A date for people to read, as the program shows dates:  `November 7, 2026` unless it says otherwise.
   * - What a date in a drawing compiles to, `<td>{its release date}</td>`, and a date joined to text.
   * - The program says otherwise with `dates are shown as short dates` (`showDatesAs()`).
   * - Its day in the reader's own time, as its parts are (`the hour of`, `the day of`):
   *   a date read from `"1977-05-25"` is that day's midnight there (`valueAsDeclared()`;  epic `data` I73).
   * - Nothing, or anything that isn't a date, stays as it is.
   * - Typed so a date comes back as text, and anything else as itself (epic `mockup` P14, T24):
   *   compiled TypeScript puts it in a drawing, which takes text, not `unknown`.
   */
  dateShown<Shown>(date: Shown): Shown extends Date ? string : Shown {
    return stringMethods.dateAs(date, shownDates) as Shown extends Date ? string : Shown
  },
  /**
   * Show every date the program draws or joins to text as `style` from now on:  `dates are shown as short dates`.
   * - A style it doesn't know:  as at first, `November 7, 2026`.
   */
  showDatesAs(style: string): void {
    shownDates = style in DATE_STYLES ? (style as DateStyle) : "plain"
  },
  /**
   * `date` said as `style`, e.g. `dateAs(date, "short")` is `11/7/26`:  `its time as a short date`.
   * - The styles, HyperTalk's and two more (`DATE_STYLES`), each as in the US:
   *   - `plain`:  `November 7, 2026`, what a program shows unless it says otherwise
   *   - `short`:  `11/7/26`, `11/7` this year;  `long`:  `Saturday, November 7, 2026`;  `abbreviated`:  `Sat, Nov 7, 2026`
   *   - `short time`:  `9:14 AM`;  `long time`:  `9:14:42 AM`
   *   - `date and time`:  `Nov 7, 2026, 9:14 AM`
   * - Said in the program's language, the order of its parts the person's region's, its time on their clock:
   *   Spain's `7/11/26`, `9:14`, `sábado, 7 de noviembre de 2026` (`dates.ts`, epic `language` P63).
   *   - `timestamp`:  `2026-11-07T17:14:42.000Z`, ISO 8601, in UTC:  what a program sends and saves
   *   - `reader`:  as the reader's own browser says a date, `Nov 7, 2026` in the US, `7 nov 2026` in Spain
   *   - `numeric date and time`:  `11/07/26 09:14:42`, the same for every reader:  month first, each part two digits,
   *     a 24-hour clock whatever their region or saved clock;  a day alone (its midnight) `11/07/26`
   * - Nothing, or anything that isn't a date, stays as it is;  a style it doesn't know is `plain`.
   */
  dateAs(date: unknown, style: string): unknown {
    if (!(date instanceof Date)) return date
    // `now`, drawn:  it keeps itself right, as often as this style shows a change (epic `solid-2-final` P35, Q1 A)
    core.clock?.tickIfLive(date, core.clock.momentForStyle(style))
    return (DATE_STYLES[style as DateStyle] ?? DATE_STYLES.plain)(date)
  },

  /**
   * This moment, as a date:  what spell's `now` compiles to.
   * - `the date` and `the time` say it as text:  `core.shortDate(core.now())`.
   * - Live where it's drawn (epic `solid-2-final` P35, Q41):  saying it, its parts or how long ago a date was asks
   *   the clock to run the drawing again as what it shows changes (`clock.ts`).
   */
  now(): Date {
    const now = new Date()
    return core.clock ? core.clock.noteLive(now) : now
  },
  /**
   * `left` and `right` joined into one text, `separator` between:  what `&` and `&&` compile to (HyperTalk's).
   * - Each said as a drawing says it:  a date as the program shows dates (`dateShown()`), nothing as `""`.
   * - Text whatever they are:  `joined(1, 2)` is `"12"`.
   */
  joined(left: unknown, right: unknown, separator = ""): string {
    return `${joinable(left)}${separator}${joinable(right)}`
  },

  /** A date's day, short:  `11/7/26` -- `the short date of its time`, HyperTalk's `the short date`. */
  shortDate(date: unknown): unknown {
    return stringMethods.dateAs(date, "short")
  },
  /** A date's day, in full:  `Saturday, November 7, 2026` -- HyperTalk's `the long date`. */
  longDate(date: unknown): unknown {
    return stringMethods.dateAs(date, "long")
  },
  /** A date's day, its names cut short:  `Sat, Nov 7, 2026` -- HyperTalk's `the abbreviated date`. */
  abbreviatedDate(date: unknown): unknown {
    return stringMethods.dateAs(date, "abbreviated")
  },
  /** A date's time of day:  `9:14 AM` -- HyperTalk's `the short time`. */
  shortTime(date: unknown): unknown {
    return stringMethods.dateAs(date, "short time")
  },
  /** A date's time of day, to the second:  `9:14:42 AM` -- HyperTalk's `the long time`. */
  longTime(date: unknown): unknown {
    return stringMethods.dateAs(date, "long time")
  },
  /** A date as an ISO 8601 timestamp, in UTC:  `2026-11-07T17:14:42.000Z` -- `the timestamp of its time`. */
  timestamp(date: unknown): unknown {
    return stringMethods.dateAs(date, "timestamp")
  },

  /**
   * A number for people to read:  `1,000,000`.
   * - Compiles from spell `{expression} with commas` (see `rules/expressions/WithCommas.ts`).
   * - Nothing stays nothing, and what isn't a number stays as it is.
   */
  withCommas(number: unknown): unknown {
    return typeof number === "number" ? number.toLocaleString("en-US") : number
  },

  /**
   * Stringify and convert to lowercase.
   * - Compiles from spell `{expression} as lower case` / `as lowercase` (see `rules/expressions/AsLowercase.ts`).
   */
  lowerCase(string: unknown): string {
    if (string == null) return ""
    return `${string as string}`.toLowerCase()
  },
  /**
   * Stringify, with each word's first letter a capital:  `"ace of spades"` is `"Ace Of Spades"`.
   * - Compiles from spell `{expression} as title case` / `as titlecase` (see `rules/expressions/AsTitleCase.ts`).
   * - Only first letters change, as a drawing's `font="title-caps"` shows it:  `"NASA rocket"` is `"NASA Rocket"`.
   * - A word starts after anything but a letter, digit or apostrophe:  `"jean-luc's"` is `"Jean-Luc's"`.
   */
  titleCase(string: unknown): string {
    if (string == null) return ""
    return `${string as string}`.replace(
      TITLE_CASE_WORD_START,
      (_, before: string, letter: string) => before + letter.toUpperCase()
    )
  },
  /**
   * The character with unicode code point `code`, e.g. `"🂠"` for `0x1F0A0`.
   * - Compiles from spell `unicode {number}`, a number worked out as the program runs (`unicode_expression`),
   *   and from `unicode 1F0A0 + n` (`unicode_offset`), as `core.unicode(0x1F0A0 + n)`.
   *   `unicode 1F0A0`, written out, compiles straight to the character.
   * - `""` for nothing, or what's no code point (not a whole number, or past `0x10FFFF`).
   */
  unicode(code: unknown): string {
    const point = Number(code)
    if (code == null || !Number.isInteger(point) || point < 0 || point > 0x10ffff) return ""
    return String.fromCodePoint(point)
  },

  /**
   * The part of `text` before a mark in it:  `its owner before "@"` is `"ada"` for `"ada@example.com"`.
   * - Compiles from spell `{text} before {mark}`, `before the last {mark}` ... (`rules/expressions/TextBeforeOrAfter.ts`).
   * - `at`:  which time the mark comes, as lists count:  `0` the first (the default), `1` the second, `-1` the last.
   * - Capitals don't count when finding the mark, as `includes` ignores them, unless `exactly`.
   * - The whole text when the mark isn't there, is there fewer times than `at` asks, or is `""`;  `""` for nothing.
   */
  textBefore(text: unknown, mark: unknown, { at = 0, exactly = false }: TextCut = {}): string {
    const whole = text == null ? "" : `${text as string}`
    const found = markAt(whole, mark, at, exactly)
    return found ? whole.slice(0, found.index) : whole
  },
  /**
   * The part of `text` after a mark in it:  `the path after the last "/"` is `"notes.md"` for `"/a/b/notes.md"`.
   * - As `textBefore()`, the other side.
   */
  textAfter(text: unknown, mark: unknown, { at = 0, exactly = false }: TextCut = {}): string {
    const whole = text == null ? "" : `${text as string}`
    const found = markAt(whole, mark, at, exactly)
    return found ? whole.slice(found.index + found.length) : whole
  }
})
Object.assign(core, stringMethods)

/** How `textBefore()` / `textAfter()` find their mark:  which time it comes, and whether capitals count. */
type TextCut = { at?: number; exactly?: boolean }

/**
 * Where `mark` comes in `text` the `at`-th time (`0` first, `-1` last), and how long it is there -- `undefined` when it
 * doesn't come that often, or is `""`.
 * - Each time after the one before, never overlapping:  `"aaa"` has `"aa"` once.
 * - Not `exactly`:  capitals don't count, found where they are in `text` itself, whatever lower case would make of them.
 */
function markAt(
  text: string,
  mark: unknown,
  at: number,
  exactly: boolean
): { index: number; length: number } | undefined {
  const looking = mark == null ? "" : `${mark as string}`
  if (!looking) return undefined
  const pattern = new RegExp(looking.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), exactly ? "gu" : "giu")
  const found = [...text.matchAll(pattern)]
  const match = found.at(at)
  return match ? { index: match.index, length: match[0].length } : undefined
}

/**
 * How a date says itself in each style -- see `dateAs()`.
 * - Each in the program's language, the person's region and their clock (`formatted()`, `core.clockOptions()`,
 *   epic `language` P63):  `11/17` in the US, `17/11` in Spain;  `9:05 PM`, or `21:05` on a 24-hour clock.
 */
const DATE_STYLES = {
  plain: (date: Date) => formatted(date, { dateStyle: "long" }),
  // the year only when it isn't this year
  short: (date: Date) =>
    formatted(date, {
      month: "numeric",
      day: "numeric",
      ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: "2-digit" })
    }),
  long: (date: Date) => formatted(date, { dateStyle: "full" }),
  abbreviated: (date: Date) => formatted(date, { weekday: "short", month: "short", day: "numeric", year: "numeric" }),
  "short time": (date: Date) => formatted(date, { hour: "numeric", minute: "2-digit", ...core.clockOptions() }),
  "long time": (date: Date) =>
    formatted(date, { hour: "numeric", minute: "2-digit", second: "2-digit", ...core.clockOptions() }),
  "date and time": (date: Date) =>
    formatted(date, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...core.clockOptions()
    }),
  timestamp: (date: Date) => date.toISOString(),
  "numeric date and time": numericDateAndTime,
  reader: (date: Date) => date.toLocaleDateString(undefined, { dateStyle: "medium" })
} satisfies Record<string, (date: Date) => string>

/**
 * `date` as `11/07/26 21:05:07`, the same for every reader:  `MM/DD/YY HH:MM:SS` on a 24-hour clock.
 * - A day alone, read as its midnight (`core.dateFrom("2026-11-07")`):  `11/07/26`.
 */
function numericDateAndTime(date: Date): string {
  const two = (part: number) => String(part).padStart(2, "0")
  const day = `${two(date.getMonth() + 1)}/${two(date.getDate())}/${two(date.getFullYear() % 100)}`
  if (isMidnight(date)) return day
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`
}

/** Is `date` its day's midnight to the millisecond, as a day alone is read? */
function isMidnight(date: Date): boolean {
  return !date.getHours() && !date.getMinutes() && !date.getSeconds() && !date.getMilliseconds()
}

/** A style `dateAs()` knows, e.g. `short`. */
type DateStyle = keyof typeof DATE_STYLES

/** How the program shows a date it draws or joins to text -- see `showDatesAs()`. */
let shownDates: DateStyle = "plain"

/** `value` as `joined()` puts it in text:  a date said in words, nothing as `""`. */
function joinable(value: unknown): string {
  if (value == null) return ""
  return `${stringMethods.dateShown(value) as string}`
}

/** A word's first letter, after the start or anything but a letter, digit, `_` or apostrophe (Python's twin:  `[^\w'’]`). */
const TITLE_CASE_WORD_START = /(^|[^\p{L}\p{N}_'’])(\p{L})/gu
