/**
 * A short CODE for each of the parser's warnings, and the page that says how to fix it (epic `solid-2-final` P34):
 * `S014`, "Say what "input" is, e.g. ...", fixed on its section of the warnings guide.
 * - Shown beside the message:  in the language server's diagnostics (`code`, its page `codeDescription`),
 *   and in `spell lint`'s lines.
 * - A code is the warning's for good:  once given, it never moves to another warning, nor is it given again.
 *   A new warning takes the next number, at the END of `WARNING_CODES`.
 * - A refusal (`SP.SpellWarnings.refuseIf()`) has one too:  it's worded from the same table.
 * - The pages:  the kit's guides, `guides/warnings/warnings.html` in English, `warnings.es.html` in Spanish,
 *   a section per code, its id the code in lowercase (`#s014`).
 *   Their test checks each code has a section in both.
 * - Plain data, and what reads it:  imports only `spell/parser/spell`'s types and the English messages.
 */
import type { SP } from "spell/parser/spell"
import { PARSER_MESSAGES } from "spell/parser/spell/languages/en/parserMessages"

export class WarningCodes {
  /**
   * Where the warnings guide is served:  the page server's address for the kit's guides.
   * - A host that serves the guides elsewhere (the editor's own server) may set it, ending in `/`.
   */
  static pagesAt = "http://localhost:4747/guides/warnings/"

  /** The code of the warning `key`, e.g. `S014` for `untyped-property`;  `undefined` for a message that has none. */
  static codeFor(key: SP.ParserMessageKey): string | undefined {
    return (WARNING_CODES as Partial<Record<SP.ParserMessageKey, string>>)[key]
  }

  /** Every code, in order, with its message key:  for the guide's test, and for a list of them. */
  static get all(): Array<{ code: string; key: SP.ParserMessageKey }> {
    return Object.entries(WARNING_CODES).map(([key, code]) => ({ code, key: key as SP.ParserMessageKey }))
  }

  /**
   * The code of a warning as it was worded, `message`, in `language`:  `undefined` when it's none of ours.
   * - Found by its words:  each coded message, its `{name}`s read as anything, in `language`'s table and English's
   *   (a key it lacks reads English).  The longest fixed words first, so a short message never takes a longer one's.
   * - Why by words:  a warning is noted already worded (`SP.SpellWarnings.note()`), by some 70 rules;
   *   this keeps their lines as they are.
   */
  static codeOf(message: string, language: SP.Language): string | undefined {
    for (const { code, pattern } of WarningCodes.patternsFor(language)) if (pattern.test(message)) return code
    return undefined
  }

  /** The page with the fix for `code`, in `lang`'s guide:  Spanish's for `es`, else English's. */
  static pageFor(code: string, lang = "en"): string {
    const page = lang === "es" ? "warnings.es.html" : "warnings.html"
    return `${WarningCodes.pagesAt}${page}#${code.toLowerCase()}`
  }

  /** Each coded message of `language`, as a pattern, longest fixed words first:  made once a language. */
  private static patternsFor(language: SP.Language): CodePattern[] {
    const known = PATTERNS.get(language)
    if (known) return known
    const patterns: CodePattern[] = []
    for (const { code, key } of WarningCodes.all) {
      const templates = new Set([language.parserMessages[key], PARSER_MESSAGES[key]].filter(Boolean) as string[])
      for (const template of templates) {
        const fixed = template.replace(PLACEHOLDER, "").length
        const source = template
          .split(PLACEHOLDER_SPLIT)
          .map((part, index) => (index % 2 ? "[\\s\\S]*?" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
          .join("")
        patterns.push({ code, pattern: new RegExp(`^${source}$`), fixed })
      }
    }
    patterns.sort((one, other) => other.fixed - one.fixed)
    PATTERNS.set(language, patterns)
    return patterns
  }
}

/** A coded message as a pattern:  its code, and how many of its letters are fixed words. */
type CodePattern = { code: string; pattern: RegExp; fixed: number }

/** Each language's patterns, made on first use. */
const PATTERNS = new WeakMap<SP.Language, CodePattern[]>()

/** A message's `{name}`, as `Language.parserMessage()` fills it. */
const PLACEHOLDER = /\{\w+\}/g

/** The same, to split a message at:  each `{name}` an odd part. */
const PLACEHOLDER_SPLIT = /\{(\w+)\}/

/**
 * Each warning's code, by its message key (`PARSER_MESSAGES`, its Warnings), in the order they were given.
 * - NEVER renumber, reuse or remove one:  a warning that goes keeps its line here, so its code stays its own.
 * - Not the pieces a warning is worded with (`the-saved-things`, `example-text` ...):  they're no warning.
 */
const WARNING_CODES = {
  "did-you-mean": "S001",
  "read-whole-field-named-by-a-value": "S002",
  "read-whole-element-reads-it": "S003",
  "read-whole-library-reads-it": "S004",
  "untyped-parameter": "S005",
  "untyped-property": "S006",
  "untyped-list-property": "S007",
  "action-without-a-name": "S008",
  "cancel-outside-an-action": "S009",
  "hook-names-no-action": "S010",
  "error-name-unknown": "S011",
  "failure-word-outside": "S012",
  "place-named-native": "S013",
  "native-outside-to": "S014",
  "native-no-code-files": "S015",
  "native-not-found": "S016",
  "native-not-in-file": "S017",
  "native-file-not-listed": "S018",
  "call-outside-wrapper": "S019",
  "the-server-outside-api": "S020",
  "wrapper-never-calls": "S021",
  "after-names-no-action": "S022",
  "made-from-each-other": "S023",
  "not-made-yet": "S024",
  "statement-in-markup": "S025",
  "not-a-dimension": "S026",
  "unknown-unit": "S027",
  "units-differ": "S028",
  "never-empty": "S029",
  "untyped-list-property-is": "S030",
  "untyped-list-variable": "S031",
  "sets-instead-of-asking": "S032",
  "untyped-set-property": "S033",
  "drawing-writes": "S034",
  "undeclared-member": "S035",
  "reads-after-wait": "S036",
  "cant-go-without-waiting": "S037",
  "cant-wait-for-toast-that-stays": "S038",
  "not-a-duration": "S039",
  "cant-wait-in-draw": "S040",
  "enabled-and-disabled-when": "S041",
  "place-read-only": "S042",
  "adds-to-a-read": "S043",
  "removes-from-a-read": "S044",
  "not-saved": "S045",
  "nothing-the-same": "S046",
  "key-written": "S047",
  "key-not-a-name": "S048",
  "key-needs-server-side": "S049",
  "key-goes-bad-header": "S050",
  "key-goes-bad-question": "S051",
  "key-goes-with-no-key": "S052",
  "place-field-gone": "S053",
  "place-field-renamed": "S054",
  "place-cant-announce": "S055",
  "change-not-saved": "S056",
  "someone-else-needs-a-type": "S057",
  "someone-else-alone": "S058",
  "someone-else-not-told": "S059",
  "people-here-only-you": "S060",
  "operation-outside-place": "S061",
  "operation-not-taken": "S062",
  "where-looks-through": "S063",
  "where-stays-here": "S064",
  "sort-stays-here": "S065",
  "sort-key-waits": "S066",
  "rider-needs-a-line-above": "S067",
  "otherwise-needs-return-if": "S068",
  "rider-only-in-a-drawing": "S069",
  "in-one-go-not-atomic": "S070",
  "no-save-step": "S071",
  "pick-file-not-a-file": "S072",
  "no-such-data-word": "S073",
  "belongs-to-saved-needs-list": "S074",
  "place-cloud-is": "S075",
  "place-cloud-name-it": "S076",
  "atmosphere-public": "S077",
  "atmosphere-your-own": "S078",
  "atmosphere-reads-here": "S079",
  "atmosphere-not-an-account": "S080",
  "operation-named-create": "S081",
  "page-size-a-whole-number": "S082",
  "atmosphere-not-a-space": "S083",
  "atmosphere-not-a-corner": "S084",
  "atmosphere-not-a-collection": "S085",
  "version-step-no-rename-there": "S086",
  "personal-folder-a-name": "S087",
  "stories-not-tags": "S088",
  "site-address-not-a-path": "S089",
  "site-link-not-outside": "S090",
  "site-param-not-on-page": "S091",
  "page-part-names-a-page": "S092",
  "site-address-taken": "S093",
  "site-card-place-not-whole": "S094",
  "site-part-not-listed": "S095",
  "layout-not-on-a-page": "S096",
  "fills-window-not-on-a-page": "S097",
  "layout-not-declared": "S098",
  "site-top-bar-retired": "S099",
  "site-no-top-bar-retired": "S100",
  "projection-not-a-folder": "S101",
  "projection-needs-a-space": "S102",
  "projection-needs-fields": "S103",
  "checked-at-most-every": "S104",
  "airtable-not-a-base": "S105",
  "airtable-last-save-wins": "S106",
  "airtable-worked-out-fields": "S107",
  "airtable-calls-count": "S108",
  "airtable-no-id-column": "S109",
  "airtable-needs-key": "S110",
  "never-both": "S111",
  "where-field-unknown": "S112",
  "hides-property": "S113",
  "possessive-either": "S114",
  "its-not-it-is": "S115",
  "possessive-needs-s": "S116",
  "possessive-declaration-plural": "S117",
  "rule-before-property": "S118",
  "always-the-same": "S119",
  "not-a-property-body-line": "S120",
  "files-not-in-python": "S121",
  "own-file-type": "S122",
  "say-is-able": "S123",
  "say-when": "S124",
  "line-end-comment": "S125",
  "choose-from-what": "S126",
  "named-twice": "S127",
  "position-not-a-kind": "S128",
  "failure-not-handled": "S129",
  "field-hides-still-arriving": "S130",
  "field-hides-live-word": "S131",
  "reply-needs-question": "S132",
  "old-form-bracketed-things": "S133",
  "space-is-a-step": "S134",
  "chart-negative-carried": "S135",
  "site-setting-not-in-address": "S136",
  "site-setting-not-kept": "S137",
  "site-setting-main-twice": "S138",
  "site-setting-twice": "S139",
  "site-settings-no-address": "S140"
} as const satisfies Partial<Record<SP.ParserMessageKey, string>>
