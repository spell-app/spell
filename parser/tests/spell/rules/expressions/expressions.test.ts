import { describe, expect, test } from "vite-plus/test"
import {
  describeParseErrors,
  describeWarnings,
  parseSpellProject,
  runSpell,
  unitTestModuleRules
} from "spell/parser/spell/test"
import { P } from "spell/parser/parser"
import { SP, spellParser } from "spell/parser/spell"
import { Precedence } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { core } from "spell/parser/core"
import { PY } from "spell/parser/py"

describe("testing spell module expressions", () => {
  unitTestModuleRules(spellParser, "expressions", core.resetRuntime)

  // describe("integration tests", () => {})
})

/**
 * Every built-in rule's non-default `priority`, and every operator's `precedence`:
 *   so neither table, `Priority` nor `Precedence`, drifts unseen.
 * - A change here is a grammar change:  say why in the rule's docstring.
 */
describe("priority and precedence", () => {
  test("every rule which sets one", () => {
    const levels = new Map(Object.entries(Precedence).map(([name, level]) => [level, `Precedence.${name}`]))
    const priorities = new Map(Object.entries(Priority).map(([name, level]) => [level, `Priority.${name}`]))
    const seen = new Map<string, string>()
    for (const rule of Object.values(spellParser.rules).flatMap(ruleAndAlternatives)) {
      const { precedence } = rule as { precedence?: unknown }
      const bits = [
        rule.priority ? (priorities.get(rule.priority) ?? `priority ${rule.priority}`) : "",
        typeof precedence === "number" ? (levels.get(precedence) ?? `precedence ${precedence}`) : ""
      ].filter(Boolean)
      if (bits.length && rule.name) seen.set(rule.name, `${rule.name}:  ${bits.join(", ")}`)
    }
    expect([...seen.keys()].sort().map((name) => seen.get(name))).toMatchInlineSnapshot(`
      [
        "account_included:  Priority.declaration",
        "action_button:  Priority.preferred",
        "action_detail:  Priority.declaration",
        "add_new_thing:  Priority.overridable",
        "after_hook:  Priority.specific",
        "and:  Precedence.and",
        "announces_changes:  Priority.declaration",
        "answer_word:  Priority.overridable",
        "any_server_call_fails:  Priority.mostSpecific",
        "as_a_date:  Precedence.comparison",
        "as_a_duration:  Precedence.comparison",
        "as_a_type:  Precedence.comparison",
        "as_file_contents:  Precedence.comparison",
        "as_it_comes:  Priority.specific",
        "as_lowercase:  Precedence.comparison",
        "as_title_case:  Precedence.comparison",
        "as_two_digits:  Precedence.comparison",
        "as_uppercase:  Precedence.comparison",
        "ask_model:  Priority.overridable",
        "asked_by:  Priority.declaration",
        "at_the_same_time:  Priority.preferred",
        "backwards_if:  Precedence.ternary",
        "before_hook:  Priority.specific",
        "belongs_to_one:  Priority.declaration",
        "browser_action:  Priority.specific",
        "can_belong_to_many:  Priority.declaration",
        "can_do:  Priority.preferred",
        "can_give_up:  Precedence.comparison",
        "can_take:  Precedence.comparison",
        "cancel_action:  Priority.preferred",
        "cancel_this_action:  Priority.overridable",
        "chart_colours_line:  Priority.kindsOwnLine",
        "chart_layer_line:  Priority.kindsOwnLine",
        "chart_panels_line:  Priority.kindsOwnLine",
        "chart_part_line:  Priority.kindsOwnLine",
        "chart_reference_line:  Priority.kindsOwnLine",
        "chart_settings_line:  Priority.kindsOwnLine",
        "chart_words_line:  Priority.kindsOwnLine",
        "checked_at:  Priority.declaration",
        "checked_every:  Priority.declaration",
        "class_member:  Priority.userDeclared",
        "collection_at:  Priority.declaration",
        "collection_searched_with:  Priority.declaration",
        "confirmed_join:  Priority.declaration",
        "context_menu_block:  Priority.preferred",
        "count_roughly:  Precedence.ternary",
        "create_hook:  Priority.specific",
        "create_list_type:  Priority.declaration",
        "create_one_of_a_kind:  Priority.declaration",
        "create_place:  Priority.aboveDeclaration",
        "create_site:  Priority.aboveDeclaration",
        "create_type:  Priority.declaration",
        "create_viewable_list_type:  Priority.declaration",
        "css_block:  Priority.declaration",
        "current_person:  Priority.overridable",
        "data_is_private:  Priority.declaration",
        "days_in_the_month:  Priority.mostSpecific",
        "days_until:  Priority.specific",
        "declare_event:  Priority.declaration",
        "define_dimension:  Priority.declaration",
        "define_group:  Priority.declaration",
        "define_media:  Priority.declaration",
        "define_menu:  Priority.declaration",
        "define_property_has:  Priority.declaration",
        "dimension_base:  Priority.declaration",
        "dimension_unit:  Priority.declaration",
        "discard_draft:  Priority.preferred",
        "divided_by:  Precedence.product",
        "does_not_include:  Precedence.comparison",
        "drag_and_drop:  Priority.declaration",
        "drag_handler:  Priority.declaration",
        "draw_chart:  Priority.specific",
        "draw_chart_type:  Priority.specific",
        "draw_it:  Priority.declaration",
        "draw_items:  Priority.specific",
        "draw_slot:  Priority.specific",
        "draw_slot_of:  Priority.specific",
        "draw_sparkline:  Priority.specific",
        "draw_thing:  Priority.preferred",
        "drawn_markup:  Priority.specific",
        "drive_editor:  Priority.overridable",
        "duration_part:  Priority.specific",
        "each_item_where:  Priority.specific",
        "else_if:  Priority.preferred",
        "enabled_operations:  Priority.aboveDeclaration",
        "ends_with:  Precedence.comparison",
        "error_is:  Priority.specific",
        "every_collection_in:  Priority.mostSpecific",
        "every_property_where:  Priority.mostSpecific",
        "every_thing_in:  Priority.mostSpecific",
        "every_timer:  Priority.specific",
        "example_block:  Priority.preferred",
        "exists:  Precedence.comparison",
        "failure_hook:  Priority.aboveDeclaration",
        "field_called:  Priority.declaration",
        "file_upload_handler:  Priority.specific",
        "filters_by:  Priority.declaration",
        "filters_by_any_field:  Priority.declaration",
        "first_few_things_in:  Priority.mostSpecific",
        "fresh_for:  Priority.declaration",
        "gives_fields_named_in:  Priority.declaration",
        "gives_many_at_once:  Priority.declaration",
        "gt_lt:  Precedence.comparison",
        "has_slots:  Priority.declaration",
        "held_for:  Priority.declaration",
        "helpful_word:  priority -2",
        "id_column:  Priority.declaration",
        "if_that_fails:  Priority.declaration",
        "if_that_fails_say:  Priority.declaration",
        "if_there_are_none:  Priority.declaration",
        "implied_it:  Priority.preferred",
        "includes:  Precedence.comparison",
        "is_a:  Precedence.comparison",
        "is_before_or_after:  Priority.specific, Precedence.comparison",
        "is_day_from_today:  Precedence.comparison",
        "is_day_part:  Precedence.comparison",
        "is_defined:  Priority.preferred, Precedence.comparison",
        "is_empty:  Precedence.comparison",
        "is_equal:  Precedence.equality",
        "is_exactly:  Precedence.equality",
        "is_gt_lt:  Precedence.comparison",
        "is_in:  Precedence.comparison",
        "is_in_a_type:  Precedence.comparison",
        "is_listed_value:  Precedence.comparison",
        "is_meridiem:  Precedence.comparison",
        "is_read_only:  Priority.declaration",
        "is_same_day_as:  Precedence.comparison",
        "is_same_type_as:  Precedence.comparison",
        "is_still_arriving:  Priority.preferred, Precedence.comparison",
        "is_weekend_day:  Precedence.comparison",
        "it_is_value:  Priority.aboveDeclaration",
        "item_of_each:  Priority.mostSpecific",
        "items_reordered:  Priority.declaration",
        "its_known_property:  Priority.preferred",
        "joined:  Precedence.join",
        "keeps_no_times:  Priority.aboveDeclaration",
        "kept_on_device:  Priority.declaration",
        "key_goes_in_address:  Priority.declaration",
        "key_goes_in_header:  Priority.declaration",
        "key_if_set:  Priority.declaration",
        "key_is_secret:  Priority.declaration",
        "key_written:  Priority.declaration",
        "kind_values:  Priority.userDeclared",
        "list_count:  Priority.mostSpecific",
        "list_filter:  Priority.specific",
        "list_filtered_here:  Precedence.ternary",
        "list_guard:  Priority.declaration",
        "list_iteration_named_for_list:  Priority.declaration",
        "list_length:  Priority.mostSpecific",
        "list_loaded_from:  Priority.declaration",
        "list_matching:  Precedence.ternary",
        "list_membership_test:  Precedence.comparison",
        "list_move:  Priority.overridable",
        "list_position:  Priority.mostSpecific",
        "list_sorted_by:  Precedence.ternary",
        "list_sorted_here:  Precedence.ternary",
        "lists_give_only:  Priority.declaration",
        "lists_under:  Priority.declaration",
        "live_event:  Priority.specific",
        "live_value:  Priority.specific",
        "load_sound:  Priority.overridable",
        "load_things:  Priority.overridable",
        "many_loaded_from:  Priority.declaration",
        "markdown_block:  Priority.preferred",
        "markdown_description:  Priority.declaration",
        "max:  Priority.specific",
        "measure_in:  Precedence.measure",
        "media_is:  Priority.specific",
        "media_length:  Priority.specific",
        "menu_bar:  Priority.declaration",
        "min:  Priority.specific",
        "minus:  Precedence.sum",
        "model_used:  Priority.declaration",
        "most_rows_each:  Priority.declaration",
        "move_tour_step:  Priority.specific",
        "named_sort:  Priority.declaration",
        "named_sorts:  Priority.declaration",
        "never_changes:  Priority.declaration",
        "next_page_by_last_id:  Priority.declaration",
        "next_page_by_number:  Priority.declaration",
        "next_page_by_offset:  Priority.declaration",
        "next_page_in:  Priority.declaration",
        "next_page_in_link:  Priority.declaration",
        "next_weekend:  Priority.overridable",
        "now:  Priority.overridable",
        "number_of_things_where:  Priority.mostSpecific",
        "on:  Priority.preferred",
        "one_thing_at:  Priority.declaration",
        "open_printing:  Priority.overridable",
        "operation_at:  Priority.declaration",
        "operation_input:  Priority.aboveDeclaration",
        "or:  Precedence.or",
        "ordinal_of_expression:  Priority.mostSpecific",
        "ordinal_where_expression:  Priority.specific",
        "outline_specifier_text_kind:  Priority.specific",
        "page_size_is:  Priority.declaration",
        "page_titles:  Priority.declaration",
        "pass_the_error:  Priority.specific",
        "picture_at:  Priority.declaration",
        "place_total:  Priority.specific",
        "play_sound:  Priority.overridable",
        "plural_call_statement:  Priority.overridable",
        "plus:  Precedence.sum",
        "possessive_ordinal:  Priority.specific",
        "possessive_property:  Priority.mostSpecific",
        "possessive_quoted_key_read:  Priority.mostSpecific",
        "preference_per_collection:  Priority.declaration",
        "projected_fields:  Priority.declaration",
        "projected_into:  Priority.declaration",
        "projected_only_where:  Priority.declaration",
        "projection_of:  Priority.aboveDeclaration",
        "property_body_must:  Priority.declaration",
        "property_expression:  Priority.preferred",
        "property_must:  Priority.declaration",
        "property_named_read:  Priority.mostSpecific",
        "published_as:  Priority.declaration",
        "quoted_key_read:  Priority.preferred",
        "quoted_property_formula:  Priority.declaration",
        "quoted_type_expression:  Priority.belowDeclaration",
        "random_item_where:  Priority.specific",
        "random_kind_value:  Priority.userDeclared",
        "range_count_where:  Priority.specific",
        "read_on_startup:  Priority.declaration",
        "read_wait:  Priority.declaration",
        "reload_things:  Priority.overridable",
        "reopen_type:  Priority.declaration",
        "replies_at:  Priority.declaration",
        "replies_at_most:  Priority.declaration",
        "requests_a_second:  Priority.declaration",
        "round_number:  Priority.preferred",
        "rows_allowed_each:  Priority.declaration",
        "rows_in:  Priority.declaration",
        "rows_only_from:  Priority.declaration",
        "saved_first:  Priority.declaration",
        "saved_in_file:  Priority.declaration",
        "saved_in_place:  Priority.aboveDeclaration",
        "saved_in_the_cloud:  Priority.aboveDeclaration",
        "saved_inline:  Priority.declaration",
        "searched_at:  Priority.declaration",
        "searches_everything:  Priority.declaration",
        "searches_with:  Priority.declaration",
        "show_it_all_in:  Priority.declaration",
        "show_site_part:  Priority.preferred",
        "show_them_all:  Priority.declaration",
        "show_them_at_a_time:  Priority.declaration",
        "show_them_in:  Priority.declaration",
        "show_them_paged:  Priority.declaration",
        "show_tour_step:  Priority.specific",
        "sign_in_menu:  Priority.overridable",
        "sign_ups_from:  Priority.declaration",
        "site_address_of:  Priority.mostSpecific",
        "site_link:  Priority.aboveDeclaration",
        "site_overlay:  Priority.aboveDeclaration",
        "site_page:  Priority.aboveDeclaration",
        "sort_direction:  Priority.declaration",
        "sort_key_field:  Priority.preferred",
        "sort_key_order:  Precedence.ternary",
        "sorts_by:  Priority.declaration",
        "sorts_by_any_field:  Priority.declaration",
        "sorts_with:  Priority.declaration",
        "sparkline_column:  Priority.declaration",
        "start_of_the_day:  Priority.mostSpecific",
        "start_tour:  Priority.specific",
        "starts_with:  Precedence.comparison",
        "stop_sound:  Priority.overridable",
        "stop_tour:  Priority.specific",
        "stored_in_memory:  Priority.aboveDeclaration",
        "stored_on_this_device:  Priority.aboveDeclaration",
        "text_before_or_after:  Priority.overridable, Precedence.cut",
        "the_date:  Priority.overridable",
        "the_deployment:  Priority.overridable",
        "the_result:  Priority.overridable",
        "their_field:  Priority.specific",
        "they_are:  Precedence.equality",
        "thing_by_id:  Priority.specific",
        "time_of_day:  Priority.overridable",
        "times:  Precedence.product",
        "token_from:  Priority.declaration",
        "token_renewed_at:  Priority.declaration",
        "total_of:  Priority.specific",
        "try_again:  Priority.overridable",
        "type_loaded_from:  Priority.aboveDeclaration",
        "type_specifier_text_kind:  Priority.specific",
        "type_verified:  Priority.aboveDeclaration",
        "ui_defaults:  Priority.declaration",
        "unicode_literal:  Priority.specific",
        "unicode_offset:  Priority.mostSpecific",
        "upgrade_method:  Priority.declaration",
        "value_if:  Priority.overridable",
        "value_kind:  Priority.declaration",
        "value_otherwise:  Priority.overridable",
        "version_step:  Priority.declaration",
        "versions_in:  Priority.declaration",
        "when_editor:  Priority.mostSpecific",
        "when_idle:  Priority.specific",
        "when_media:  Priority.specific",
        "when_someone_else_changes:  Priority.specific",
        "when_thing_changes:  Priority.specific",
        "when_uploading:  Priority.specific",
        "while_hook:  Priority.specific",
        "while_waiting:  Priority.declaration",
        "while_waiting_say:  Priority.declaration",
        "with_commas:  Precedence.comparison",
        "without_closing:  Priority.specific",
        "without_waiting:  Priority.specific",
        "wrapper_action:  Priority.specific",
        "writes_like:  Priority.declaration",
      ]
    `)
  })

  /** `rule`, and each rule of a same-named `Group` it stands for. */
  function ruleAndAlternatives(rule: P.Rule): P.Rule[] {
    return rule instanceof P.Group ? [rule, ...rule.rules] : [rule]
  }
})

/**
 * `Negatable` words:  which of a word's forms are negated is said by its syntax's `negated` group.
 */
describe("Negatable", () => {
  /** `true` / `false` if `input` matches negatable rule `word` negated / not, `undefined` if it doesn't match. */
  function negatedIn(parser: SP.SpellParser, word: string, input: string) {
    const match = parser.getScope().parse(input, word)
    return match ? SP.Negatable.isNegated(match) : undefined
  }

  test.each([
    ["is", "is", false],
    ["is", "is not", true],
    ["is", "isn't", true],
    ["is", "isnt", true],
    ["can", "can", false],
    ["can", "cannot", true],
    ["can", "can't", true],
    ["will", "will", false],
    ["will", "won't", true],
    ["has", "has", false],
    ["has", "doesn't have", true]
  ])("`%s`:  '%s' is negated:  %s", (word, input, negated) => {
    expect(negatedIn(spellParser, word, input)).toBe(negated)
  })

  test("several positive forms, in any order -- e.g. a translation's own word", () => {
    const parser = spellParser.clone({ module: "negatable-test" })
    parser.addRule(SP.Negatable.specialize({ ruleName: "tiene" }), { syntax: "((negated:no tiene)|tiene|tienen)" })
    expect(negatedIn(parser, "tiene", "tiene")).toBe(false)
    expect(negatedIn(parser, "tiene", "tienen")).toBe(false)
    expect(negatedIn(parser, "tiene", "no tiene")).toBe(true)
  })
})

/**
 * Article agreement, English's half (epic `spanish` P8):  `a` before a consonant sound, `an` before a vowel sound.
 * - A warning under the article, never an error:  the line still parses.
 * - Spanish's half, gender and number:  `tests/spell/rules/es/expressions/expressions.test.ts`.
 */
describe("article agreement", () => {
  /** The warnings `lines` parse with, in a fresh scope called `scopeName`. */
  const warningsIn = (lines: string[], scopeName: string) =>
    describeWarnings(spellParser.getScope(scopeName).parse(lines.join("\n"), "block"))

  test('`a apple` warns "an apple"?, under the article, and still parses', () => {
    const block = spellParser.getScope("agreement-a-apple").parse("a apple is a thing", "block")
    expect(describeParseErrors(block)).toEqual([])
    expect(describeWarnings(block)).toEqual(['1:0 Did you mean "an apple"?'])
  })

  test('`an card` warns "a card"?, wherever it is', () => {
    const lines = ["a card is a thing", "the x is a new card", "if the x is an card then print 1"]
    expect(warningsIn(lines, "agreement-an-card")).toEqual(['3:12 Did you mean "a card"?'])
  })

  test("no type needed:  `a apple` warns though nothing is called `apple`", () => {
    const lines = ["a card is a thing", "to peel a apple:", "\tprint 1"]
    expect(warningsIn(lines, "agreement-no-type")).toEqual(['2:8 Did you mean "an apple"?'])
  })

  test("by the noun's first sound:  `an hour`, `a unicorn`, `a user`, `a one-of-a-kind thing` agree", () => {
    const lines = [
      "an hour is a thing",
      "a unicorn is a thing",
      "a user is a thing",
      "an apple is a thing",
      "a card is a thing",
      "an apple has a unicorn as a unicorn",
      "an apple has an hour as an hour"
    ]
    expect(warningsIn(lines, "agreement-sounds")).toEqual([])
  })

  test("never a variable named `a`, nor an article before a structural word", () => {
    const lines = ["set a to 1", "if a is 1 then print a", "set an to 2", "print an + a"]
    expect(warningsIn(lines, "agreement-variable")).toEqual([])
  })
})

/**
 * Cutting text, `text_before_or_after` (epic `spell-main` P5):  what each cut gives when it runs, and the lines that
 * aren't one.
 * - Its wordings and what they compile to:  its rule tests, in `expressions.en.ts`.
 */
describe("cutting text:  before and after", () => {
  /** What `expression` gives, run after `before`. */
  const cut = (expression: string, before: string[] = []) =>
    runSpell([...before, `set answer to ${expression}`])("answer").answer

  test.each([
    ['"ada@example.com" before "@"', "ada"],
    ['"ada@example.com" after "@"', "example.com"],
    ['"/a/b/notes.md" after the last "/"', "notes.md"],
    ['"/a/b/notes.md" before the last "/"', "/a/b"],
    ['"a/b/c/d" before the second "/"', "a/b"],
    ['"a/b/c/d" after the second "/"', "c/d"],
    ['"a/b/c/d" before the penultimate "/"', "a/b"],
    ['"report.final.pdf" after the last "."', "pdf"],
    ['"Ada Lovelace" before " "', "Ada"]
  ])("%s is %j", (expression, expected) => {
    expect(cut(expression)).toBe(expected)
  })

  test.each([
    ['"scheduler" before "@"', "scheduler"],
    ['"scheduler" after "@"', "scheduler"],
    ['"a/b" before the third "/"', "a/b"],
    ['"a/b" after the third "/"', "a/b"],
    ['"a@b" before ""', "a@b"]
  ])("the whole text when the mark isn't there, or not that often, or is empty:  %s is %j", (expression, expected) => {
    expect(cut(expression)).toBe(expected)
  })

  test("nothing cut is empty text", () => {
    expect(cut('who before "@"', ["set who to nothing"])).toBe("")
  })

  test("capitals don't count when finding the mark, unless it says `exactly`", () => {
    expect(cut('"aXbxc" before "x"')).toBe("a")
    expect(cut('"aXbxc" before exactly "x"')).toBe("aXb")
    expect(cut('"aXbxc" after exactly the last "X"')).toBe("bxc")
  })

  test("every ordinal, once", () => {
    const path = ['set path to "1/2/3/4/5/6/7/8/9/10/11/12"']
    const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]
    ordinals.forEach((ordinal, index) => {
      expect(cut(`path before the ${ordinal} "/"`, path)).toBe(
        Array.from({ length: index + 1 }, (_, n) => n + 1).join("/")
      )
    })
    expect(cut('path after the penultimate "/"', path)).toBe("11/12")
    expect(cut('path after the last "/"', path)).toBe("12")
    expect(cut('path after the final "/"', path)).toBe("12")
  })

  test("it cuts, then joins with `+`;  `as upper case` after it changes what's cut", () => {
    const owner = ['set owner to "ada@example.com"']
    expect(cut('owner before "@" + " until 6:15"', owner)).toBe("ada until 6:15")
    expect(cut('owner before "@" as upper case', owner)).toBe("ADA")
  })

  test("adding to a list at a place still adds to the list", () => {
    const run = runSpell([
      "set names to a new list of text",
      'add "a" to names',
      'add "c" to names',
      'add "b" to names before "c"'
    ])
    expect([...(run("names").names as Iterable<unknown>)]).toEqual(["a", "b", "c"])
  })

  test("in Python:  `core.text_before()` and `core.text_after()`, which time and `exactly` as keywords", () => {
    const lines = [
      'set path to "/a/b/notes.md"',
      'set owner to path before "@"',
      'set name to path after exactly the last "/"',
      'set top to path before the second "/"'
    ]
    const [file] = parseSpellProject([{ path: "/Test.spell", contents: lines.join("\n") }]).files
    const python = String(PY.PyWriter.instance.writeMatch(file!.match!))
    expect(python).toContain('owner = core.text_before(path, "@")')
    expect(python).toContain('name = core.text_after(path, "/", at=-1, exactly=True)')
    expect(python).toContain('top = core.text_before(path, "/", at=1)')
  })

  /** The parse errors of `lines`, in a fresh scope. */
  const errorsIn = (lines: string[]) =>
    describeParseErrors(spellParser.getScope(`text-cut-${lines.join()}`).parse(lines.join("\n"), "block"))

  test("a pile's ends aren't a text's:  `top` and `bottom` are refused", () => {
    expect(errorsIn(['set path to "a/b"', 'set cut to path after the top "/"'])).not.toEqual([])
    expect(errorsIn(['set path to "a/b"', 'set cut to path before the bottom "/"'])).not.toEqual([])
  })

  test("what isn't text isn't cut:  `its due before now` stays an error", () => {
    expect(errorsIn(["set due to now", "set cut to due before now"])).not.toEqual([])
  })
})
