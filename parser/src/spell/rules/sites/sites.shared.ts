import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
// Import directly, not the expressions' barrel:  `SpellProject` reads this file, and must not bring the grammar
import { Wording } from "spell/parser/spell/rules/expressions/Wording"
import { ObjectLiteralProperty } from "spell/parser/spell/rules/properties/ObjectLiteralProperty"
import { paramsOf, queryParamsOf } from "spell/util/addressPattern"

/**
 * One page of a site, as its line says it, and as the site's class lists it (`static pages`).
 * - e.g. `- it has a film page at "/films/:film", named "Film"` =>
 *   `{ name: "film page", page: "FilmPage", address: "/films/:film", title: "Film", params: ["film"] }`
 */
export type SitePageEntry = {
  /** the page's words, as the line names it:  `film page` */
  name: string
  /** the page's class:  `FilmPage` */
  page: string
  /** where it is, from the site's root:  `/films/:film`, its parameters `:name` */
  address: string
  /** what the site calls it, in its navigation, if the line names it:  `Film` */
  title?: string
  /** the icon before its title in the site's navigation, one of Spell UI's, if the line names it:  `film` */
  icon?: string
  /** what its tab says in a page's `<site-tabs/>`, if the line names it, else its title:  `Usage` */
  tab?: string
  /** what the line files it under, to group and search a site's pages by:  `["Forms", "Inputs"]` */
  tags?: string[]
  /** how far along it is, if the line says:  `old`, `new`, `mocked` or `built` (epic `mockup` P13, T14) */
  state?: string
  /** a thumbnail of it, if the line names one:  a file of the project, `snapshots/films.png` */
  thumbnail?: string
  /** the real page it stands for, on the live site, if the line says:  `https://example.com/films` */
  live?: string
  /** the `<group>` it's under, at the site's top level:  `Hardware` */
  group?: string
  /** the icon its `<group>`'s line names, before the group's name in the site's navigation:  `microchip` */
  groupIcon?: string
  /** which row of its section on the site editor's board its card is in, from 1, if the line says */
  row?: number
  /** which column of its section, from 1 */
  column?: number
  /** its card's colour on the board, one of Spell UI's, if the line says;  the parts under it take it too */
  color?: string
  /** its address's parameters, each one of the page's own properties:  `["film"]` */
  params?: string[]
  /** the pages under it, as the lines under its line list them */
  pages?: SitePageEntry[]
  /** the links out of the site under it, among those pages (`SiteLinkEntry`) */
  links?: SiteLinkEntry[]
}

/**
 * One link out of a site, in its navigation among its pages, as the site's class lists it
 * (`static links`, or a page's `links`).
 * - e.g. `- it has a link to "https://docs.example.com", named "Help", icon "book"`, after two pages =>
 *   `{ link: "https://docs.example.com", title: "Help", icon: "book", at: 2 }`
 */
export type SiteLinkEntry = {
  /** where it goes, outside the site:  `https://docs.example.com` */
  link: string
  /** what the navigation calls it, if the line names it;  else its address */
  title?: string
  /** the icon before its title in the navigation, one of Spell UI's, if the line names it:  `book` */
  icon?: string
  /** the `<group>` it's under, at the site's top level:  `Help` */
  group?: string
  /** the icon its `<group>`'s line names */
  groupIcon?: string
  /** its place among the pages beside it:  after the first `at` of them */
  at: number
}

/**
 * One dialog or sidebar of a site:  named once, opened from any of its pages, with no address of its own.
 * - e.g. `- it has a settings dialog` => `{ name: "settings dialog" }`, and `view: "SettingsDialog"` when a view of
 *   that name is declared
 */
export type SiteOverlayEntry = {
  /** its words, as the line names it:  `settings dialog` */
  name: string
  /** the view it draws, when one of its name is declared:  `SettingsDialog` */
  view?: string
  /** which row of its section on the site editor's board its card is in, from 1, if the line says */
  row?: number
  /** which column of its section, from 1 */
  column?: number
  /** its card's colour on the board, one of Spell UI's, if the line says */
  color?: string
}

/** Where a part's card sits in its section of the site editor's board, and its colour:  what the end of its line says. */
export type SiteCardDetails = Pick<SitePageEntry, "row" | "column" | "color">

/**
 * What the end of a part's line says about its card:  `, in row 2 column 3, colored blue` (epic `mockup` T31).
 * - Only what it says:  none of the keys when the line says nothing.
 * - `undefined` when its row or column isn't a whole number from 1:  the caller refuses the line, saying why.
 */
export function cardDetailsOf(groups: {
  row?: P.Match
  column?: P.Match
  color?: P.Match
}): SiteCardDetails | undefined {
  const { row, column, color } = groups
  const place = row && column ? { row: Number(row.raw), column: Number(column.raw) } : {}
  if (row && column && !(isCardPosition(place.row) && isCardPosition(place.column))) return undefined
  const named = Wording.meaningOf(color)
  return { ...place, ...(named && { color: named }) }
}

/** Is `number` a row or column:  whole, from 1? */
function isCardPosition(number: number | undefined): boolean {
  return Number.isInteger(number) && number! >= 1
}

/** The message refusing a line whose `row` and `column` aren't a place in a section. */
export function cardPlaceMessage(language: SP.Language, groups: { row?: P.Match; column?: P.Match }): string {
  return language.parserMessage("site-card-place-not-whole", {
    row: groups.row?.raw ?? "",
    column: groups.column?.raw ?? ""
  })
}

/** The site whose body `scope` is in:  its type, or `undefined` anywhere else. */
export function siteOf(scope: P.Scope): P.TypeScope | undefined {
  const type = P.SubjectScope.of(scope)?.subjectType
  return type?.isA("Site") ? type : undefined
}

/**
 * The declared type `words` name, if any:  `film page` => `FilmPage`.
 * - Read as a type is named everywhere:  a name of several words dashed, `film-page`, then class-cased.
 */
export function typeNamed(scope: P.Scope, words: string): P.TypeScope | undefined {
  const type = scope.getType(classFor(words))
  return type instanceof P.TypeScope && !type.stub ? type : undefined
}

/**
 * The class `words` name:  `film page` => `FilmPage`, whether or not anything declares it yet.
 * - A site may list a page before any file declares it:  it waits under this name (epic `mockup` P17).
 */
export function classFor(words: string): string {
  const name = SP.typeName(words.trim().split(/\s+/).join("-"))
  return P.isValueType(name) ? name : P.classCase(name)
}

/**
 * The view of a dialog or sidebar named `name`:  by its whole name, else without the word that says what it is
 * (`System Notices sidebar` => the view `System Notices`).
 */
export function overlayViewNamed(scope: P.Scope, name: string): P.TypeScope | undefined {
  const whole = typeNamed(scope, name)
  if (whole?.isA("View")) return whole
  const words = name.trim().split(/\s+/)
  const shorter = overlayKindOf(scope, words.at(-1))
    ? words.slice(0, -1)
    : overlayKindOf(scope, words[0]) && words.slice(1)
  const view = shorter && shorter.length ? typeNamed(scope, shorter.join(" ")) : undefined
  return view?.isA("View") ? view : undefined
}

/**
 * The page `words` name:  the whole words first (`film page`), then without the word that says "page"
 * (`button usage page` => the notebook `button usage`).
 */
export function pageNamed(scope: P.Scope, words: string): P.TypeScope | undefined {
  const whole = typeNamed(scope, words)
  if (whole?.isA("Page")) return whole
  const all = words.trim().split(/\s+/)
  if (all.length < 2) return undefined
  // the word "page" last, in English (`button usage page`), or first in Spanish, with its "of" (`página de uso`)
  let shorter: string[] | undefined
  if (SP.typeName(all.at(-1)!) === "page") shorter = all.slice(0, -1)
  else if (SP.typeName(all[0]!) === "page") shorter = all.slice(Wording.reads(scope, "receiver_of", all[1]!) ? 2 : 1)
  const page = shorter?.length ? typeNamed(scope, shorter.join(" ")) : undefined
  return page?.isA("Page") ? page : undefined
}

/** The tags a line wrote, split at their commas:  `"Forms, Inputs"` => `["Forms", "Inputs"]`;  blanks and repeats left out. */
export function tagsIn(text: string): string[] {
  return [
    ...new Set(
      text
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean)
    )
  ]
}

/** Each parameter in `address`, by the property it fills:  `/films/:film/people/:person_id` => `film`, `person id`. */
export function paramsIn(address: string): string[] {
  return [...address.matchAll(PARAM)].map(([, name]) => name!.replace(/[_-]+/g, " "))
}

/** A parameter in an address, as the router writes one:  `:film`, `:rest*`. */
const PARAM = /:([\p{L}\p{N}_-]+)\*?/gu

/**
 * Which of a site's pages-without-an-address `name` is, in the scope's language:  its not found page, its error page,
 * or neither (epic `mockup` P2).
 * - e.g. `not found page`, `missing page`, `error page`;  Spanish's `página no encontrada`, `página de error`
 */
export function specialPageOf(scope: P.Scope, name: string): "notFound" | "error" | undefined {
  if (Wording.reads(scope, "site_not_found_page", name)) return "notFound"
  if (Wording.reads(scope, "site_error_page", name)) return "error"
  return undefined
}

/**
 * Is `name` a site's top bar, in the scope's language:  `top bar`, Spanish's `barra superior` (epic `mockup` T35)?
 * - Retired by page layouts (T39):  read only to say so.
 */
export function topBarOf(scope: P.Scope, name: string): "topBar" | undefined {
  return Wording.reads(scope, "site_top_bar", name) ? "topBar" : undefined
}

/**
 * The class of the program's MAIN layout, the one every page is in unless its line says otherwise (epic `mockup` T39):
 * the page layout whose words read as the language's `site_main_layout`, `main layout` (Spanish `diseño principal`).
 * - `undefined` when the program has none:  its pages are drawn in the site's built-in frame.
 * - Read once the whole project has parsed:  the layout's file may come after the site's.
 */
export function mainLayoutOf(scope: P.Scope): string | undefined {
  const layouts = (scope.types?.get() ?? []).filter(
    (type) => !type.stub && type.isA("PageLayout") && type.name !== "PageLayout"
  )
  return layouts.find((type) => Wording.reads(scope, "site_main_layout", wordsOf(type.name)))?.name
}

/** The words a class's name says:  `MainLayout` => `main layout`, `DiseñoPrincipal` => `diseño principal`. */
function wordsOf(className: string): string {
  return className.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").toLowerCase()
}

/**
 * Does `words` name one of a site's parts, for `go to the ...` and `show the ...` (epic `mockup` P2):
 * a page the program declares, a dialog or sidebar by its kind's word, or its not found or error page?
 * - Read without the site:  a page's lines usually come before the site's, so its parts aren't known yet.
 * - Nor every page:  one declared further down the file counts by its word `page`.
 * - What the site really lists is checked once the project has parsed:  `refuseUnlistedPart()`.
 */
export function namesSitePart(scope: P.Scope, words: string): boolean {
  if (namesSitePage(scope, words)) return true
  const all = words.trim().split(/\s+/)
  return !!(overlayKindOf(scope, all.at(-1)) ?? overlayKindOf(scope, all[0]))
}

/**
 * Do `words` name one of a site's PAGES:  one the program declares, its not found or error page, or (a page declared
 * further down the file, not known yet) words whose last word (Spanish's first) says it's a page.
 * - What `the address of the ...` takes (epic `mockup` P8):  a dialog or a sidebar has no address.
 */
export function namesSitePage(scope: P.Scope, words: string): boolean {
  if (pageNamed(scope, words) || specialPageOf(scope, words) || listedPage(scope, words) || pageAhead(scope, words))
    return true
  const all = words.trim().split(/\s+/)
  return all.length > 1 && (SP.typeName(all.at(-1)!) === "page" || SP.typeName(all[0]!) === "page")
}

/**
 * Does a site already parsed list a page named `words`?  A site file read before its pages' files names every page,
 * so `go to the Datasets Screen` reads in a file before the one declaring it, whatever its last word.
 */
function listedPage(scope: P.Scope, words: string): boolean {
  const wanted = sameWords(words)
  return (scope.types?.get() ?? []).some(
    (type) =>
      !type.stub && type.isA("Site") && Object.values(type.sitePages ?? {}).some((part) => sameWords(part) === wanted)
  )
}

/**
 * Is `words` a page declared in a file not read yet, `Session Screen is a page`, by the project's scan of its
 * declarations (`SP.SpellParser.declaredSuperTypes()`):  so a link to it reads in a file read before both its own and
 * the site's, whatever its last word.
 */
function pageAhead(scope: P.Scope, words: string): boolean {
  const type = scope.getType(classFor(words))
  return type instanceof P.TypeScope && !!type.stub && type.isA("Page")
}

/** Which kind of part `word` says, in the scope's language:  `dialog`, `sidebar`, or neither. */
export function overlayKindOf(scope: P.Scope, word: string | undefined): "dialog" | "sidebar" | undefined {
  if (!word) return undefined
  if (Wording.reads(scope, "site_dialog", word)) return "dialog"
  if (Wording.reads(scope, "site_sidebar", word)) return "sidebar"
  return undefined
}

/**
 * SIDE EFFECT:  `match`, naming site part `words`, won't compile if no site of the program lists it (epic `mockup` P3,
 * T6):  checked against the site's own lines once the whole project has parsed, so a page declared further down the
 * file is fine, and a misspelled one is an error at this line, naming the parts the site has.
 * - Its not found and error pages always count:  a site that deleted one shows a built-in one.
 * - A program with no site isn't refused:  a library's `go to ...` may be for a site in the program that imports it.
 */
export function refuseUnlistedPart(match: P.Match, words: string): void {
  const { scope } = match
  if (specialPageOf(scope, words)) return
  const wanted = sameWords(words)
  const sites = () =>
    (scope.types?.get() ?? []).filter((type) => !type.stub && type.isA("Site") && type !== siteType(scope))
  const partsOf = (site: P.TypeScope) => [...Object.values(site.sitePages ?? {}), ...(site.siteOverlays ?? [])]
  SP.SpellWarnings.refuseIf(
    match,
    () =>
      SP.Language.of(scope).parserMessage("site-part-not-listed", {
        part: words.trim(),
        parts: sites().flatMap(partsOf).join(", ")
      }),
    () => {
      const all = sites()
      return all.length > 0 && !all.some((site) => partsOf(site).some((part) => sameWords(part) === wanted))
    }
  )
}

/** `words`, compared as a site's lines name them:  spaces collapsed, case ignored. */
function sameWords(words: string): string {
  return words.trim().split(/\s+/).join(" ").toLowerCase()
}

/** The built-in `Site` type itself, which lists nothing. */
function siteType(scope: P.Scope): P.TypeScope | undefined {
  return scope.getType("Site")
}

////////////////
// ## A page's settings, after `with` (epic `spell-main` P13)
////////////////

/** One setting a line gives a page:  `instance = named` names `instance`, its value the match after `=`. */
export type SiteSetting = { name: string; said: P.Match; value: P.Match }

/**
 * The settings `settings` gives, after `with`:  `with instance = named, show = "graph"` => `instance`, `show`.
 * - Only `name = value` ones (or `is`, `of`, as `a new film with ...` reads them):  `undefined` when one is any other
 *   kind (`with jokers`, `with the suit`), so the line isn't read this way and `with this film` stays the main thing.
 * - None (`[]`) for no `with`.
 */
export function settingsIn(settings: P.Match | undefined): SiteSetting[] | undefined {
  if (!settings) return []
  const all: SiteSetting[] = []
  for (const item of settings.items ?? []) {
    const { property, value } = item.groups as { property?: P.Match; value?: P.Match }
    if (item.rule.constructor !== ObjectLiteralProperty || !property || !value) return undefined
    all.push({ name: wordsIn(property), said: item, value })
  }
  return all
}

/**
 * The record the settings are handed in, keyed as the page's address names each:  `{ instance: named }`,
 * `{ "pane-columns": "*,420px" }`;  `undefined` for none.
 * - A name no address of the program has is keyed by its words, dashed:  the running site reads it as its page's
 *   address names it (`SiteBase.addressWith()`).
 */
export function settingsAST(match: P.Match, page: string, settings: SiteSetting[]): P.ASTObjectLiteral | undefined {
  if (!settings.length) return undefined
  const names = addressOfPage(match.scope, page)
  const named = names ? settingNamesIn(names) : []
  return new P.ASTObjectLiteral(match, {
    properties: settings.map(({ name, said, value }) => {
      const key = named.find((each) => sameSetting(each, name)) ?? name.split(" ").join("-")
      return new P.ASTObjectLiteralProperty(said, {
        property: new P.ASTPropertyLiteral(said, { value: key, asWritten: true }),
        value: P.asAST<P.ASTExpression>(value.AST)
      })
    })
  })
}

/**
 * SIDE EFFECT:  `match`, giving part `words` the settings `settings`, won't compile while one of them isn't the page's
 * to set (epic `spell-main` P13):  checked against its site's line once the whole project has parsed, as
 * `refuseUnlistedPart()` checks its name.  One message, the first that holds:
 * - a part with no address (a dialog, a sidebar) takes none
 * - a setting given twice
 * - a name its address doesn't have:  a property of the page's that it doesn't keep there says so, and how to keep it
 * - its main thing, after `for` and again after `with`
 * - A page no site lists isn't checked:  `refuseUnlistedPart()` says so, or it's a library's.
 */
export function refuseWrongSettings(
  match: P.Match,
  words: string,
  thing: P.Match | undefined,
  settings: SiteSetting[]
): void {
  if (!settings.length) return
  const problem = () => settingsProblem(match.scope, words, thing, settings)
  SP.SpellWarnings.refuseIf(
    match,
    () => problem() ?? "",
    () => !!problem(),
    settings[0]!.said
  )
}

/** What's wrong with the settings `settings` gives part `words`, as its message:  `undefined` for nothing. */
function settingsProblem(
  scope: P.Scope,
  words: string,
  thing: P.Match | undefined,
  settings: SiteSetting[]
): string | undefined {
  const language = SP.Language.of(scope)
  const address = addressOfPage(scope, words)
  if (!address && (listedOverlay(scope, words) || !namesSitePage(scope, words)))
    return language.parserMessage("site-settings-no-address", { part: words.trim() })
  const twice = settings.find(({ name }, at) => settings.slice(0, at).some((each) => sameSetting(each.name, name)))
  if (twice) return language.parserMessage("site-setting-twice", { setting: twice.name })
  if (!address) return undefined
  const names = settingNamesIn(address)
  const page = pageNamed(scope, words)
  for (const { name } of settings) {
    if (names.some((each) => sameSetting(each, name))) continue
    if (page?.hasProperty(name)) {
      const kept = [...queryParamsOf(address), name.split(" ").join("-")]
      return language.parserMessage("site-setting-not-kept", {
        page: words.trim(),
        setting: name,
        example: `{?${kept}}`
      })
    }
    return language.parserMessage("site-setting-not-in-address", {
      page: words.trim(),
      setting: name,
      settings: listIn(language, names)
    })
  }
  const main = thing && mainParamOf(page, address, thing)
  const again = main && settings.find(({ name }) => sameSetting(main, name))
  if (again) return language.parserMessage("site-setting-main-twice", { setting: again.name })
  return undefined
}

/**
 * The parameter the main thing `thing` fills, in page `page`'s address `address`:  the one whose property is of its
 * type, else the first -- as the running site picks it (`SiteBase.paramFor()`).
 */
function mainParamOf(page: P.TypeScope | undefined, address: string, thing: P.Match): string | undefined {
  const params = paramsOf(address)
  const type = thing.datatype
  const ofItsType =
    type &&
    params.find((param) => {
      const member = page?.getMember(param.replace(/[_-]+/g, " "))
      return member instanceof P.ScopeVariable && member.datatype === type
    })
  return ofItsType ?? params[0]
}

/** Every setting address `address` keeps, as it names them:  its path's, then its `?...` part's. */
function settingNamesIn(address: string): string[] {
  return [...paramsOf(address), ...queryParamsOf(address)]
}

/** The address of the page `words` names, as a site of the program lists it:  `undefined` for none. */
function addressOfPage(scope: P.Scope, words: string): string | undefined {
  const wanted = sameWords(words)
  for (const site of listingSites(scope)) {
    const found = Object.entries(site.sitePages ?? {}).find(([, part]) => sameWords(part) === wanted)
    if (found) return found[0]
  }
  return undefined
}

/** Does a site of the program list `words` as a part with no address:  a dialog, a sidebar, its not found page? */
function listedOverlay(scope: P.Scope, words: string): boolean {
  const wanted = sameWords(words)
  return listingSites(scope).some((site) => (site.siteOverlays ?? []).some((part) => sameWords(part) === wanted))
}

/** The program's sites, `Site` itself left out. */
function listingSites(scope: P.Scope): P.TypeScope[] {
  return (scope.types?.get() ?? []).filter((type) => !type.stub && type.isA("Site") && type !== siteType(scope))
}

/** Do setting names `one` and `other` name the same:  `pane columns`, `pane-columns` and `pane_columns` do. */
function sameSetting(one: string, other: string): boolean {
  const plain = (name: string) =>
    name
      .trim()
      .toLowerCase()
      .split(/[\s_-]+/)
      .join(" ")
  return plain(one) === plain(other)
}

/** The words in `match`, one space between each:  `pane  columns` => `pane columns`. */
function wordsIn(match: P.Match): string {
  return `${match.raw}`.trim().split(/\s+/).join(" ")
}

/** `names` as a sentence lists them, in `language`:  `a, b and c` (no comma before the `and`, as the guides write it). */
function listIn(language: SP.Language, names: string[]): string {
  return new Intl.ListFormat(language.lang === "en" ? "en-GB" : language.lang, { type: "conjunction" }).format(names)
}
