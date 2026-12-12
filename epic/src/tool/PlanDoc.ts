import { parseHTML } from "linkedom"

import { escapeRegExp } from "spell/util/string"
import {
  AWAY,
  AWAY_ID,
  OVERVIEW_ID,
  OVERVIEW_PART_ID,
  SectionIds,
  isItemId,
  type EpicData,
  type EpicTag,
  type PageSectionKind
} from "spell/epic/definitions"
import { PlanDates } from "spell/epic/dates"
import { Markup, type MarkupContent } from "spell/epic/markup"
import { PageStages, PhaseIds, PhaseMoves, PhaseStatuses, type PageStage } from "spell/epic/phases"
import { ThreadFacts } from "spell/epic/comments"
// Import directly:  the page client's pure helpers, never its barrel (the browser's `ReviewClient`)
import { parseSetLetter, reopensCanceled, setPicksOf } from "spell/epic/review/review.types"
// the words' pictures alone:  the review barrel is the browser client's
import { Pictures } from "spell/epic/review/Pictures"
import { EXCERPT_LENGTH } from "spell/epic/tools/BlockAnchors.js"
import { TitlePrefix } from "spell/epic/components/epic-item/TitlePrefix"
// Import directly:  the colour rule's pure file, not `epic-section`'s barrel (which defines its element)
import { StateFilter } from "spell/epic/components/epic-section/StateFilter"
import type { ClosedAs } from "spell/epic/components/epic-item/ItemBadge"

import { FIX_LABEL, FollowUpSummary } from "./FollowUpSummary"
import {
  NightSummary,
  OLD_TODO,
  type AwayPart,
  type NeedLine,
  type NeedPart,
  type SummaryOptions
} from "./NightSummary"

import {
  CALM_ID,
  CANCELED,
  JUDGEMENT_ID,
  CLOSED,
  ITEM_STATUSES,
  KINDS,
  REQUESTED_ID,
  ISSUE_ID,
  MANUAL_TEST_ID,
  TODO_ID,
  OBSOLETE_ID,
  PROMISED_CARD,
  OLD_DECISION,
  PHASE_FIELDS,
  PHASE_STATUSES,
  CardText,
  PlanDocError,
  QUESTION_ID,
  REVIEW_AS,
  NEW_PHASE,
  START_IN_PHASE,
  START_NOW_CARD,
  START_NOW_DID,
  START_NOW_WORK,
  UNDERWAY_CARD,
  isItemKind,
  isPhaseStatus,
  type AddItemOptions,
  type UpdateBecame,
  type AddPhaseOptions,
  type BackfilledCommit,
  type CommitLogEntry,
  type BackfillOptions,
  type CommitOptions,
  type CommitTarget,
  type Duration,
  type ParsedCommit,
  type ChooseOptions,
  type DecideOptions,
  type FinishedState,
  type ItemDescription,
  type ItemFacts,
  type ItemKind,
  type ItemText,
  type Landing,
  type KeptNote,
  type MarkResult,
  type OptionCard,
  type OriginalOptions,
  type OriginalResult,
  type Phase,
  type PhaseFieldValues,
  type PhaseWindow,
  type PlanMark,
  type RemovedPhase,
  type RenameResult,
  type ReviewAs,
  type AddStatusOptions
} from "./planDoc.types"

import { AuthorWords } from "./AuthorWords"
import { ChangeOriginals } from "./ChangeOriginals"
import { CommentList, type Comment, type CommentPlace } from "./CommentList"
import { IncomingHtml } from "./IncomingHtml"
import { PhaseTakes } from "./PhaseTakes"
import { PhaseNumbers } from "./PhaseNumbers"
import { PlanCommits } from "./PlanCommits"
import { PlanItem } from "./PlanItem"
import { PlanMarkup } from "./PlanMarkup"
import { PlanReader } from "./PlanReader"
import { PlanTime } from "./PlanTime"
import { SelfFix } from "./SelfFix"
import { MADE_FROM_PAGE } from "./TheirWords"
import { UpdateMarks } from "./UpdateMarks"
import { UpdateSummary } from "./UpdateSummary"
import { HandedOnFixes, Migrations } from "./migrations"
import { OptionSets } from "./OptionSets"
import { CHANGE_ID, KICKOFF_ID, ReviewInbox, STAGE_ID, SUMMARY_ID, UPDATE_ID, type SetPick } from "./ReviewInbox"

/****************
 * ### `PlanDoc`
 * A parsed epic page in `<epic-*>` markup, `epics/<name>/<name>.plan.html`, and the edits `epic` makes
 * to it.  What's data (ids, statuses, review marks, dates):  `PLAN-DOC.md` beside this.
 * - Every edit makes or sets `<epic-*>` elements THROUGH `spell-epic` `Markup`:  data in attributes, prose in children,
 *   checked against the definitions.  It never writes layout:  the elements draw their chrome (chips, labels, the
 *   step label, progress, a phase's Plan changes box, the Plan hung? notice ...).
 * - Children go where their parent's content model lists them (`Markup.place()`):  a phase's Symptom before its Goal, an
 *   item's text before its Choices, answer, replies, Original Discussion and commits.
 * - Pure:  a parsed document in, changes on it;  no files, no git, no clock unless passed one.
 *   The command line reads and writes the doc (its lock, its parts, links and formatting) and hands this the document.
 * - Reading (the summary, the review lists, item states) is `PlanReader`'s.
 * - The item STATE logic (stamps, colours, review marks, what a mark does) is the old tool's, unchanged (P7 ported
 *   it 1:1;  P8 switched its markup).
 ****************/
export class PlanDoc extends PlanReader {
  /**
   * What of the epic's work isn't on main yet, from git (`PlanDocFiles.landing()`, epic `epic-engine` I273), which
   * `updateStates()` marks on the page (`updateLanded()`);  `undefined` (default):  the marks stay as they are
   * - handed in, so the doc stays pure:  the command line asks git
   */
  landing: Landing | undefined

  /** `PlanDoc` of HTML text;  `options` as the constructor's. */
  static parse(html: string, now?: Date, options?: ConstructorParameters<typeof PlanDoc>[2]): PlanDoc {
    return new PlanDoc(parseHTML(html).document as unknown as Document, now, options)
  }

  /** The doc as HTML text, ready to write:  boolean attributes bare, the doctype lower-case, `&` escaped (I2). */
  toString(): string {
    return PlanMarkup.serializePage(this.document)
  }

  ////////////////
  // ## The page
  ////////////////

  /** `<epic-page>`;  throws when the doc has none (not an epic page, or one in the old markup). */
  get page(): Element {
    const page = this.document.querySelector("epic-page")
    if (!page) throw new PlanDocError("no <epic-page> in the doc:  is it an epic page in the <epic-*> markup?")
    return page
  }

  /** `<epic-overview>`;  throws when there's none. */
  get overview(): Element {
    const overview = this.page.querySelector(":scope > epic-overview")
    if (!overview) throw new PlanDocError("no <epic-overview> in the doc")
    return overview
  }

  /** The epic's title:  `<epic-page title>`. */
  get title(): string {
    return this.document.querySelector("epic-page")?.getAttribute("title") ?? ""
  }

  /** A FUTURE epic:  `<epic-page future>`. */
  get future(): boolean {
    return Boolean(this.document.querySelector("epic-page")?.hasAttribute("future"))
  }

  /** A STANDING epic (epic `epic-workflow`):  `<epic-page standing>`, open for good;  every phase done is NOT done. */
  get standing(): boolean {
    return Boolean(this.document.querySelector("epic-page")?.hasAttribute("standing"))
  }

  /**
   * The page's STAGE (epic `epic-engine` P29):  `<epic-page stage>`, `overview`, `phases` or `building`;
   * a page with none is `building` (`PageStages.of()`).
   */
  get stage(): PageStage {
    return PageStages.of(this.document.querySelector("epic-page"))
  }

  /** The saga this epic serves (epic `epic-workflow` P15):  `<epic-page saga>`, its id;  `null` when it names none. */
  get saga(): string | null {
    return this.document.querySelector("epic-page")?.getAttribute("saga") || null
  }

  /** The phases a `/bedtime` run is on:  `<epic-page bedtime>`, `null` when none is. */
  get bedtimeRun(): string | null {
    return this.document.querySelector("epic-page")?.getAttribute("bedtime") || null
  }

  /** The Overview's total:  `<epic-overview estimate>`. */
  get estimate(): string | undefined {
    return this.document.querySelector("epic-page > epic-overview")?.getAttribute("estimate") ?? undefined
  }

  /** Stamp "updated" with today:  `<epic-page updated>`. */
  touch(): void {
    Markup.set(this.page, { updated: this.today })
  }

  /** The page's section of `kind` (`<epic-section kind>` in `<epic-page>`), or `null`. */
  findSection(kind: PageSectionKind): Element | null {
    return this.document.querySelector(`epic-page > epic-section[kind="${kind}"]`)
  }

  /** The page's section of `kind`;  made, empty, in its place when the doc has none. */
  section(kind: PageSectionKind): Element {
    const found = this.findSection(kind)
    if (found) return found
    const section = this.make("epic-section", { id: SectionIds[kind], kind })
    Markup.place(this.page, section)
    return section
  }

  ////////////////
  // ## Phases
  ////////////////

  /** The `<epic-phase>`s, in order. */
  get phaseElements(): Element[] {
    return Array.from(this.document.querySelectorAll('epic-page > epic-section[kind="phases"] > epic-phase'))
  }

  /**
   * Every phase, in order:  `{ n, number, id, name, status, estimate, took, span }`, from each `<epic-phase>`.
   * - `n`:  its place in the list, from 1:  what this class's methods take (`phase(n)`)
   * - `number`:  the number people see and say (`7`, `11.1`;  `PhaseIds.numberOf()`), not its id
   */
  get phases(): Phase[] {
    return this.phaseElements.map((phase, index) => {
      const estimate = phase.getAttribute("estimate")
      return {
        n: index + 1,
        number: PhaseIds.numberOf(phase),
        id: phase.id,
        name: PlanItem.titleOf(phase),
        status: phase.getAttribute("status") ?? "todo",
        estimate: estimate && estimate !== "TBD" ? estimate : undefined,
        took: phase.getAttribute("took") ?? undefined,
        span: phase.getAttribute("span") ?? undefined
      }
    })
  }

  /** The phase at place `n`'s `<epic-phase>`:  the `n`th, from 1;  throws when there's none. */
  phase(n: number): Element {
    const phase = this.phaseElements[n - 1]
    if (!phase) throw new PlanDocError(`no phase at place ${n} in the doc`)
    return phase
  }

  /** The phase at place `n`'s label, as people say it:  `P7`, `P11.1`. */
  phaseLabel(n: number): string {
    return PhaseIds.labelOf(this.phase(n))
  }

  /**
   * The phase whose id is `id` (`p-epic-migrate`);  `undefined` for none.
   * - an OLD id (`p3`) no phase has any more (a mark or a link from before `stable-phase-ids`):  the 3rd phase
   */
  phaseById(id: string): Element | undefined {
    const phases = this.phaseElements
    const phase = phases.find((each) => each.id === id)
    if (phase) return phase
    const n = PhaseIds.oldNumber(id)
    return n === undefined ? undefined : phases[n - 1]
  }

  /**
   * The PLACE of the phase `ref` names (from 1:  what `phase(n)` takes), as people name one (`PhaseIds.find()`):
   * `7`, `P7`, `#p7`, `11.1`, `P11.1`, its id (`p-epic-migrate`), its name or slug (`Epic Migrate`, `epic-migrate`).
   * - throws for none, saying what there is
   */
  phasePlace(ref: string | number): number {
    const phases = this.phaseElements
    const phase = PhaseIds.find(phases, ref)
    if (!phase) {
      const range = phases.length
        ? `${PhaseIds.labelOf(phases[0]!)}-${PhaseIds.labelOf(phases.at(-1)!)}, or a phase's name`
        : "none yet"
      const said = String(ref).trim()
      throw new PlanDocError(
        `no phase ${/^[Pp]?\d+(\.\d+)?$/.test(said) ? said.replace(/^[Pp]?/, "P") : `"${said}"`} in the doc (${range})`
      )
    }
    return phases.indexOf(phase) + 1
  }

  /**
   * Add phase `name` (2-4 words);  returns its PLACE (`phaseLabel()` says its number).
   * - its id:  STABLE, made from `name` once and kept for good (`PhaseIds.make()`:  `p-epic-migrate`), so a rename
   *   or a later insert never moves what points at it
   * - `symptom` / `changes` / `goal` / `files` / `verify`:  its `<epic-field>`s, as HTML:
   *   the symptom one line, the changes two or three, the goal a `<ul>` (the details)
   *   - omitted ones get `TBD` to fill in, but the goal:  optional once there's a symptom or changes
   *   - neither of those:  the shape before P3 of `windows-and-review`, Goal / Files / Verify
   * - `estimate` (`1-2h`):  `<epic-phase estimate>`
   * - WHERE:  every phase number is WHOLE, its place (epic `epic-engine` I126;  Owen, 2026-10-25:  "ditch the 17.1
   *   and just reorder");  an insert renumbers the phases after it, and what names them follows (`renumberAll()`)
   *   - `after` (`add-phase --after 11`):  the new P12, right after P11;  the phases after it move down one
   *   - `before` (`add-phase --before N`, epic `skillz`):  the new phase N, the phases from N on moving down one
   *   - either way only TO-DO phases move (`makeRoomForPhase()`):  a started one's commits and log say its number
   *   - neither:  last;  but the DOC PASS FLOATS (epic `epic-engine` P33, M4):  when the last phase is Doc Review
   *     (`DOC_REVIEW`), the new one goes before it, and the Doc Review moves down one:  docs never trail the code
   *     - a Doc Review under way or done is to do again (logged), keeping its name:  it takes in the new phase's
   *       docs when it runs again
   * - a future epic with a phase is planned:  no longer future;  the "Plan hung?" notice (drawn while there's no
   *   phase) goes by itself
   * - throws for both `before` and `after`, or a refused place (`makeRoomForPhase()`), changing nothing
   */
  addPhase(name: string, { estimate, before: asked, after, ...values }: AddPhaseOptions = {}): number {
    if (asked !== undefined && after !== undefined) throw new PlanDocError("add-phase:  --before or --after, not both")
    const docReview =
      asked !== undefined || after !== undefined || DOC_REVIEW.test(name) ? undefined : this.lastDocReview()
    const elements = this.phaseElements
    if (after !== undefined) this.phase(after)
    // `--after` the last phase:  last, nothing to make room before
    const placed = asked ?? (after !== undefined ? after + 1 : docReview?.n)
    const before = placed !== undefined && (asked !== undefined || placed <= elements.length) ? placed : undefined
    if (docReview && docReview.status !== "todo") {
      Markup.set<"epic-phase">(elements.at(-1)!, { status: "todo" })
      this.log(`P${docReview.number} ${docReview.name}:  back to do (was ${docReview.status}), after the new phase`)
    }
    // the room first:  a refused place changes nothing (the Doc Review is to do by then, above)
    if (before !== undefined) this.makeRoomForPhase(before)
    const numbers = before === undefined ? undefined : PhaseNumbers.snapshot(this.document)
    const section = this.section("phases")
    if (this.future) Markup.set(this.page, { future: false })
    const framed = values.symptom !== undefined || values.changes !== undefined
    // Claude's build plan only once written (`--plan`, P33):  no TBD for it
    const fields = PHASE_FIELDS.filter((name) => name !== "plan" || values.plan !== undefined)
      .filter((name) =>
        framed ? name !== "goal" || values.goal !== undefined : name !== "symptom" && name !== "changes"
      )
      .map((name) => this.make("epic-field", { name }, this.incoming(values[name] ?? "TBD")))
    const id = PhaseIds.make(name, PhaseIds.idsIn(this.document))
    const phase = this.make("epic-phase", { id, title: name, status: "todo", estimate }, fields)
    if (before !== undefined) this.phase(before).before(phase)
    else section.append(phase)
    // the phases after it moved down a number:  what names them follows (r21)
    if (numbers) this.renumberAll(numbers)
    this.updateEstimate()
    return this.phaseElements.indexOf(phase) + 1
  }

  /** The last phase, when it's the doc pass (`DOC_REVIEW`, its name);  else `undefined`. */
  private lastDocReview(): Phase | undefined {
    const last = this.phases.at(-1)
    return last && DOC_REVIEW.test(last.name) ? last : undefined
  }

  /**
   * Check there's room for a new phase at place `n`, before the phase there now (`add-phase --before n`):
   * it and every later phase move down a number once it's in (`addPhase()`);  returns `n`.
   * - only NUMBERS move (P15):  a phase's id is stable, so its links, comments, marks and part file stay put
   *   - the `P5` in the words of links to it (`href="#p-docs"`) says `P6`
   *   - the `phase` / `of` of items, UPDATE markers and Updated lines (the phase active then, by number)
   * - prose naming a phase without a link ("P5 tries it") isn't changed:  link phases to keep them right
   * - throws if there's no phase `n`, or a phase from `n` on has started
   *   (done or active:  its commits and log say its number)
   */
  makeRoomForPhase(n: number): number {
    const phases = this.phases
    if (!Number.isInteger(n) || n < 1 || n > phases.length) {
      throw new PlanDocError(`--before ${n}:  no such phase (${phases.length ? `1-${phases.length}` : "none yet"})`)
    }
    // a dropped phase may move down a number too:  nothing was built under it (I228)
    const started = phases.find((phase) => phase.n >= n && !PlanDoc.canRenumber(phase.status))
    if (started) throw new PlanDocError(`--before ${n}:  P${started.number} has started;  only to-do phases move down`)
    return n
  }

  /**
   * Rename phase `P6` or item `J3` (`target`, any case;  `6`, a phase's id or name are a phase too) to `title`, plain
   * text (`html`:  `title` is HTML, a `slot="title"` child when it has markup);  returns what it did:
   * `{ id, label, was, title, links }` (`rename <name> <P6 | id> "New title"`, epic `epic-workflow`).
   * - a phase keeps its id (P15:  made from the name it was added under, kept for good)
   * - its `title`, or its `slot="title"` child's words:  the UPDATE markers riding in the slot stay;
   *   a slot left plain goes back to a `title`
   * - links to it (`href="#p6"`) whose words say the old title are rewritten:  `P6 · Old` -> `P6 · New`, `Old` ->
   *   `New`;  any other words stay (`P6`, "the next phase"), and so does a link in an Original Discussion (history)
   * - a phase:  also each item's queued `work` that names it (`P6 · Old`, what a todo's `next` writes)
   * - an item is stamped and flagged UPDATE, as any change to it;  a phase isn't
   * - SIDE EFFECT:  logs it
   * - throws for no such phase or item, an empty title, or the title it has already
   */
  renameEntry(target: string, title: string, { html = false }: { html?: boolean } = {}): RenameResult {
    const key = String(target).trim().toLowerCase()
    const element = isItemId(key) && !OLD_PHASE_REF.test(key) ? this.item(key) : this.phase(this.phasePlace(key))
    const label = element.localName === "epic-phase" ? PhaseIds.labelOf(element) : element.id.toUpperCase()
    const was = PlanItem.titleOf(element)
    const heading = html ? this.titleFromHTML(title) : { title: PlanMarkup.squeeze(title) }
    const shown = heading.slot ? PlanMarkup.squeeze(heading.slot.textContent ?? "") : heading.title!
    if (!shown) throw new PlanDocError(`rename ${label}:  the new title is empty`)
    if (shown === was) throw new PlanDocError(`${label} is titled "${was}" already`)
    this.retitle(element, heading)
    const links = this.relinkTitle(element.id, label, was, shown)
    if (element.localName === "epic-phase") {
      for (const item of this.allItems.filter((each) => each.getAttribute("work") === `${label} · ${was}`))
        Markup.set<"epic-item">(item, { work: `${label} · ${shown}` })
    } else {
      this.stamp(element)
      this.markUpdate(element)
    }
    this.log(`${label} renamed:  "${was}" -> "${shown}"${links ? ` (${links} link${links === 1 ? "" : "s"})` : ""}`)
    return { id: element.id, label, was, title: shown, links }
  }

  /**
   * `element`'s title is `heading` now (`titleFromHTML()`'s shape):  plain words in its `title`, or in its title slot
   * beside the UPDATE markers already riding there;  markup, a title slot holding it (and those markers).
   */
  private retitle(element: Element, heading: { title?: string; slot?: Element }): void {
    const old = element.querySelector(':scope > [slot="title"]')
    const markers = Array.from(old?.querySelectorAll(":scope > epic-update") ?? [])
    if (!old && !heading.slot) {
      Markup.set(element, { title: heading.title })
      return
    }
    const slot = heading.slot ?? this.document.createElement("span")
    if (!heading.slot) {
      slot.setAttribute("slot", "title")
      slot.textContent = heading.title!
    }
    for (const marker of markers) slot.append(this.document.createTextNode(" "), marker)
    if (old) old.replaceWith(slot)
    else {
      element.removeAttribute("title")
      element.prepend(slot)
    }
    if (!slot.children.length) this.untitleSlot(slot)
  }

  /**
   * Every link to `#id` whose words say `was` (`P6 · Old`, or `Old` alone) says `title` instead;  how many changed.
   * - a link in an Original Discussion is history:  left
   * - the words in a link with markup are changed in the text node holding them;  one split across markup stays
   */
  private relinkTitle(id: string, label: string, was: string, title: string): number {
    let changed = 0
    for (const link of PlanItem.current(this.document.querySelectorAll(`a[href="#${id}"]`))) {
      const words = PlanMarkup.squeeze(link.textContent ?? "")
      const labelled = new RegExp(`^${label}\\s*·\\s*`, "i").exec(words)
      if (words !== was && !(labelled && words.slice(labelled[0].length) === was)) continue
      const text = textNodes(link)
        .filter((node) => node.textContent!.includes(was))
        .at(-1)
      if (!text) continue
      const at = text.textContent!.lastIndexOf(was)
      text.textContent = `${text.textContent!.slice(0, at)}${title}${text.textContent!.slice(at + was.length)}`
      changed++
    }
    return changed
  }

  /** Set phase `n`'s estimate (`2h`, `1-2h`), then the Overview's total. */
  setEstimate(n: number, estimate: string): void {
    Markup.set(this.phase(n), { estimate })
    this.updateEstimate()
  }

  /**
   * The Overview's total, `<epic-overview estimate>`:  every phase's estimate added up, and what's left (phases not
   * done):  `4h-5h 30m in all, 2h-3h left (P5 not estimated)`.
   * - an estimate that won't parse (`TBD`, "a day") is named as not counted;  no phase estimated:  no total
   * - then, once done phases have a measured time (`took`, epic `epic-engine` P41), what they took against their
   *   estimate, and the clock time they ran over:  `;  3 done took 1h 9m / 9h, estimated 4h-6h` (`tookSummary()`)
   */
  updateEstimate(): void {
    const counted = this.phases.map((phase) => ({ ...phase, range: PlanTime.parseDuration(phase.estimate) }))
    const estimated = counted.filter((phase) => phase.range)
    if (!estimated.length) {
      Markup.set(this.overview, { estimate: undefined })
      return
    }
    const total = PlanTime.sumRanges(estimated.map((phase) => phase.range!))
    // what's left:  the phases not finished (a dropped one is never built:  I228)
    const left = PlanTime.sumRanges(
      estimated.filter((phase) => !PhaseStatuses.isFinished(phase.status)).map((phase) => phase.range!)
    )
    const missing = counted.filter((phase) => !phase.range).map((phase) => `P${phase.number}`)
    let text = `${PlanTime.formatRange(total)} in all, ${PlanTime.formatRange(left)} left`
    if (missing.length) text += ` (${missing.join(", ")} not estimated)`
    text += PlanDoc.tookSummary(counted)
    Markup.set(this.overview, { estimate: text })
  }

  /**
   * What the done phases with a measured time took, against their estimates:  `;  3 done took 1h 9m, estimated
   * 4h-6h`;  `""` when none has one.
   * - only the phases with BOTH, so the two numbers are about the same work
   * - their clock time beside it, added up (`span`, epic `epic-engine` I127):  `3 done took 1h 9m / 9h, ...`
   *   - some without one (done before spans were written):  said apart, so `/` always compares the same phases:
   *     `...;  2 of them took 41m / 5h`
   */
  private static tookSummary(phases: (Phase & { range?: Duration })[]): string {
    const timed = phases.flatMap((phase) => {
      const took = PlanTime.parseDuration(phase.took)
      if (phase.status !== "done" || !took || !phase.range) return []
      return [{ took: took.min, range: phase.range, span: PlanTime.parseDuration(phase.span)?.min }]
    })
    if (!timed.length) return ""
    const addUp = (phases: typeof timed) => {
      const took = phases.reduce((total, phase) => total + phase.took, 0)
      const span = phases.reduce((total, phase) => total + (phase.span ?? 0), 0)
      return { took: PlanTime.formatMinutes(took), span: PlanTime.formatMinutes(span) }
    }
    const estimate = PlanTime.formatRange(PlanTime.sumRanges(timed.map((phase) => phase.range)))
    const { took, span } = addUp(timed)
    const spanned = timed.filter((phase) => phase.span !== undefined)
    if (spanned.length === timed.length) return `;  ${timed.length} done took ${took} / ${span}, estimated ${estimate}`
    const summary = `;  ${timed.length} done took ${took}, estimated ${estimate}`
    if (!spanned.length) return summary
    const some = addUp(spanned)
    return `${summary};  ${spanned.length} of them took ${some.took} / ${some.span}`
  }

  /**
   * Set phase `n` to `status` (`todo` / `active` / `done` / `dropped`).
   * - `done` removes the phase's UPDATE markers (`removeUpdateMarkers()`):  the bare labels on items, and the
   *   updates to prose outside a phase;  once it's finished, those changes are just the plan.
   *   A phase's own plan changes stay.
   * - `done` with `{ done }` (HTML:  a `<ul>` of what was built, what Owen will ask about first):  its Done field
   * - `done` accepts a build plan still marked waiting (`acceptPlan()`)
   * - `done` with `{ minutes }`:  how long Claude worked on it (`WorkTime`), as `<epic-phase took>`, and the log
   *   line says it:  `P41 done:  took 21m` (epic `epic-engine` P41);  0 or none:  no `took`
   *   - beside it, `span`:  how long it was under way by the clock (`spanOf()`, epic `epic-engine` I127)
   * - `dropped` (epic `epic-engine` I228):  never built, and won't be;  finished, as `done` is (`PhaseStatuses`)
   *   - its UPDATE markers go, as `done`'s;  its plan is NOT accepted:  nothing was built
   *   - with `{ why }` (HTML:  `Moved to P38`):  its Dropped field, in place of Done (a Done field goes);  each bare
   *     phase number in it (`P38`) becomes a link to that phase (`linkPhases()`);  the log line says it
   * - a finished status stamps when, `done-at` (epic `epic-engine` I170:  green for 3 days, then grey);  any other
   *   status removes it;  any status but `dropped` removes a Dropped field
   * - throws on any other status
   * - SIDE EFFECT:  logs the change
   */
  setPhase(
    n: number,
    status: string,
    { done, why, minutes }: { done?: string; why?: string; minutes?: number } = {}
  ): void {
    if (!isPhaseStatus(status)) throw new PlanDocError(`status must be ${PHASE_STATUSES.join(" / ")}, not "${status}"`)
    const finished = PhaseStatuses.isFinished(status)
    const doneAt = finished ? PlanTime.isoMinutes(this.now) : undefined
    const took = status === "done" && minutes ? PlanTime.formatMinutes(minutes) : undefined
    // read before `status` is written:  until it says done, the window runs to now (the log has no `done` line yet)
    const span = took ? this.spanOf(n) : undefined
    Markup.set<"epic-phase">(this.phase(n), { status, doneAt })
    if (finished) this.removeUpdateMarkers(n)
    if (status === "done") {
      if (done) this.setDone(n, done)
      // built, so its plan was accepted:  a plan rewritten after the Accept (or held, I221) never leaves a done phase
      // "waiting"
      if (PLAN_ASKED.has(this.phase(n).getAttribute("plan") ?? "")) this.acceptPlan(this.phase(n))
      if (took) Markup.set<"epic-phase">(this.phase(n), { took, span })
    }
    if (status !== "dropped") this.setField(this.phase(n), "dropped", "")
    let said = ""
    if (status === "dropped" && why?.trim()) {
      this.setField(this.phase(n), "done", "")
      this.setField(this.phase(n), "dropped", why)
      const field = this.phase(n).querySelector(':scope > epic-field[name="dropped"]')!
      this.linkPhases(field, this.phase(n))
      said = `:  ${PlanMarkup.squeeze(field.textContent ?? "")}`
    }
    this.updateEstimate()
    this.log(`${this.phaseLabel(n)} ${status}${took ? `:  took ${took}` : said}`)
  }

  /**
   * Each bare phase number in `root`'s words (`P38`, outside a link) made a link to that phase:
   * `<a href="#p-real-sign-in-mail-2">P38 · Real Sign-In Mail</a>`, eating the ` · Real Sign-In Mail` already after it.
   * - not `self`, nor a number no phase has:  left as written
   */
  private linkPhases(root: Element, self: Element): void {
    const phases = this.phaseElements
    const walker = this.document.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */)
    const texts: Text[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (!node.parentElement?.closest("a")) texts.push(node as Text)
    for (const text of texts) {
      const words = text.data
      const parts: (string | Element)[] = []
      let from = 0
      for (const match of words.matchAll(/\bP(\d+)\b/g)) {
        const phase = PhaseIds.find(phases, match[1]!)
        if (!phase || phase === self) continue
        const title = PhaseIds.titleOf(phase)
        const named = ` · ${title}`
        const end = match.index + match[0].length
        const eats = words.startsWith(named, end) ? named.length : 0
        const link = this.document.createElement("a")
        link.setAttribute("href", `#${phase.id}`)
        link.textContent = `${PhaseIds.labelOf(phase)} · ${title}`
        parts.push(words.slice(from, match.index), link)
        from = end + eats
      }
      if (!parts.length) continue
      parts.push(words.slice(from))
      text.replaceWith(...parts.filter((part) => part !== ""))
    }
  }

  /**
   * May a phase of `status` take another number (an insert before it, a phase moved past it)?  To do, or dropped
   * (epic `epic-engine` I228):  nothing was built under it, so no commit says its number;  a done or active one keeps
   * its own.
   */
  private static canRenumber(status: string): boolean {
    return status === "todo" || status === "dropped"
  }

  /**
   * Phase `n` took `minutes` of Claude's time (`epic phase seo#P3 took`, worked out again for a phase done before):
   * `<epic-phase took>`, and `span` from the log again (`spanOf()`), then the Overview's total;  logged.
   */
  setTook(n: number, minutes: number): void {
    const took = PlanTime.formatMinutes(minutes)
    Markup.set<"epic-phase">(this.phase(n), { took, span: this.spanOf(n) })
    this.updateEstimate()
    this.log(`${this.phaseLabel(n)} took:  ${took}`)
  }

  /**
   * When phase `n` was at work, as the log says (`P3 active`, `P3 done`):  from its last `active` before the done,
   * to its last `done` (a phase not done yet:  to now);  `undefined` when the log never says it went active.
   * - the log names a phase by its number at the time:  a phase renumbered since (a move, an insert before
   *   decimal numbers) finds no lines, or another's
   */
  activeWindow(n: number): PhaseWindow | undefined {
    const label = this.phaseLabel(n)
    const said = new RegExp(`^${escapeRegExp(label)} (active|done)\\b`)
    const events = Array.from(this.section("log").querySelectorAll("epic-event")).flatMap((event) => {
      const status = said.exec(event.textContent?.trim() ?? "")?.[1]
      const at = Date.parse(event.getAttribute("at") ?? "")
      return status && !Number.isNaN(at) ? [{ status, at }] : []
    })
    const done = this.phase(n).getAttribute("status") === "done"
    const to = done ? events.findLast((event) => event.status === "done")?.at : this.now.getTime()
    if (to === undefined) return undefined
    const from = events.findLast((event) => event.status === "active" && event.at <= to)?.at
    return from === undefined ? undefined : { from, to }
  }

  /**
   * How long phase `n` was under way by the clock (`activeWindow()`), as `<epic-phase span>` writes it:  `4h`;
   * waits on Owen included, so against `took` it shows how fast the epic really moves (epic `epic-engine` I127).
   * - `undefined`:  the log has no start for it, or it ran under a minute
   */
  private spanOf(n: number): string | undefined {
    const window = this.activeWindow(n)
    const minutes = window && Math.round((window.to - window.from) / 60_000)
    return minutes ? PlanTime.formatMinutes(minutes) : undefined
  }

  /** Phase `n`'s Done field (`<epic-field name="done">`):  what was built, as HTML;  replaces an earlier one. */
  setDone(n: number, html: string): void {
    this.setField(this.phase(n), "done", html)
  }

  /**
   * Set phase `n`'s fields:  `{ symptom, changes, goal, files, verify, choices }`, as HTML;  each one given replaces that
   * field, or is made in its place;  `""` removes it.  Returns the fields set, by label (`Symptom` ...).
   * - `plan`:  Claude's build plan, waiting for Owen's Accept;  `accepted` (`--accepted`, epic `epic-engine` I163):
   *   written accepted, for a plan Owen accepted with comments that it now folds in (no second Accept)
   */
  setPhaseFields(n: number, values: PhaseFieldValues, { accepted = false }: { accepted?: boolean } = {}): string[] {
    const phase = this.phase(n)
    const set: string[] = []
    for (const name of PHASE_FIELDS) {
      const html = values[name]
      if (html === undefined) continue
      this.setField(phase, name, html)
      set.push(`${name[0]!.toUpperCase()}${name.slice(1)}`)
    }
    // its own option sets (epic `epic-engine` P50):  a field of `<epic-choices>`, not one `addPhase()` fills with TBD
    if (values.choices !== undefined) {
      this.setField(phase, "choices", values.choices)
      set.push("Choices")
    }
    // Claude's build plan (epic `epic-engine` P33):  a new one waits for Owen's Accept;  removed, nothing waits
    if (values.plan !== undefined) {
      // the doc pass never waits for an Accept (Owen, 2026-10-25:  "I shouldn't have to accept `doc review` phase");
      // nor a plan Owen accepted with comments, now folded in (`accepted`, epic `epic-engine` I163)
      const docReview = DOC_REVIEW.test(PhaseIds.titleOf(phase))
      // a held phase's new plan stays held (epic `epic-engine` I221):  paused till Owen accepts it
      const held = values.plan && !docReview && !accepted && phase.getAttribute("plan") === "held"
      if (values.plan && (docReview || accepted)) this.acceptPlan(phase)
      else if (!held) {
        Markup.set<"epic-phase">(phase, { plan: values.plan ? "waiting" : undefined })
        // a new plan waits:  the field's old Accept stamp goes with the plan it was for (epic `epic-engine` I509)
        const field = phase.querySelector(':scope > epic-field[name="plan"]')
        if (field) Markup.set<"epic-field">(field, { accepted: undefined })
      }
      const said = docReview
        ? "accepted, the doc pass"
        : accepted
          ? "accepted, the person's comments folded in"
          : held
            ? "on hold, till the person accepts it"
            : "waiting for the person's Accept"
      const label = PhaseIds.labelOf(phase)
      this.log(values.plan ? `${label} plan written:  ${said}` : `${label} plan removed`)
    }
    return set
  }

  /**
   * Owen accepted phase `phase`'s build plan (Accept plan, epic `epic-engine` P33):  the plan field `accepted` (now),
   * the phase `plan="accepted"`;  Claude builds it next.
   * - an option set in its body still open takes its recommended option, as an approval does on a question (epic
   *   `epic-engine` P50:  `OptionSets.takeRecommended()`);  returns what it took, for the log line (`""` for none)
   */
  acceptPlan(phase: Element): string {
    const field = phase.querySelector(':scope > epic-field[name="plan"]')
    if (field) Markup.set<"epic-field">(field, { accepted: PlanTime.clockTime(this.now) })
    Markup.set<"epic-phase">(phase, { plan: "accepted" })
    return new OptionSets(this).takeRecommended(phase)
  }

  /**
   * Owen HELD phase `phase` (its accepted thumbs up un-clicked, epic `epic-engine` I218):  PAUSED till he accepts its
   * plan again (`plan="held"`, the field's `accepted` gone), so no session builds it till then.
   * - not `waiting` (epic `epic-engine` I221;  Owen, 2026-11-04:  "These are paused, red feels wrong"):  it asks
   *   nothing of him, so it's drawn paused (grey), not red, and never counts among the plans waiting
   */
  holdPlan(phase: Element) {
    const field = phase.querySelector(':scope > epic-field[name="plan"]')
    if (field) Markup.set<"epic-field">(field, { accepted: undefined })
    Markup.set<"epic-phase">(phase, { plan: "held" })
  }

  /**
   * The items whose CHANGE MARKS in phase `n` already say what an Update block `html` would, upper case;  `[]`:  write
   * the block (epic `epic-engine` I159;  Owen, 2026-10-29:  an Update block only when no mark says it).
   * - `forIds` (`updated --for q53,j3`):  the items the change is for;  said when EVERY one has a mark in the phase
   * - none given:  the item ids `html` names, and its comment ids (`C2`, T100),
   *   said when every one has a mark of this pass (`UpdateMarks`:  stamped within `SAME_PASS_MINUTES`, or not stamped
   *   yet) and `html` names no file (a move the marks can't say)
   * - names no item:  `[]`, a change no item caused
   */
  marksSay(n: number, html: string, forIds?: readonly string[]): string[] {
    const phase = this.phase(n)
    const given = forIds?.map((id) => id.toLowerCase())
    const text = this.incoming(html)
      .map((node) => node.textContent ?? "")
      .join(" ")
    if (!given && UpdateMarks.namesFile(text)) return []
    const ids = given ?? [...UpdateMarks.idsIn(text), ...UpdateMarks.commentsIn(text)]
    const marked = UpdateMarks.marked(phase, ids, given ? undefined : this.now)
    return ids.length && marked.length === ids.length ? ids.map((id) => id.toUpperCase()) : []
  }

  /**
   * A change to phase `n`'s plan, `html` (what changed, and why), as one `<epic-update at summary>` block at the END of
   * the phase's description (Owen, 2026-10-11:  "The updated blocks themselves go at the end of the phase
   * description"), after the ones before it.
   * - where:  after Goal (and Owen's kept notes), before Done, the commits, Files, Verify and To review
   *   (`Markup.place()`, the vocabulary's order)
   * - `at`:  now, `YYYY-MM-DD HH:MM`;  `phase`:  the phase active when it was written, if any
   * - `summary`:  as given, else the first sentence of `html` (`UpdateSummary`);  drawn `Update: <summary>`
   * - it STAYS when a phase is done (unlike the UPDATE markers);  given its id, and the phase's `to-see` lists it while
   *   it's new (`updateUpdates()`, every edit)
   * - old prose shapes in `html` (a Net effect paragraph, a code accordion ...) become elements (`IncomingHtml`)
   * - NOT for a change an answer caused, which its change marks say:  `marksSay()` first (`updated` asks it)
   * - Owen's own answer carried out (`forIds`, the items it's for, else the ids it names):  written seen, no news for
   *   him (`seenAsOwens()`, I179);  returns the line saying so, else `""`
   * - SIDE EFFECT:  logs it
   */
  addPhaseUpdate(
    n: number,
    html: string,
    { summary, forIds }: { summary?: string; forIds?: readonly string[] } = {}
  ): string {
    const phase = this.phase(n)
    const nodes = this.incoming(html)
    const given = PlanMarkup.squeeze(summary ?? "")
    const data = {
      at: PlanTime.clockTime(this.now),
      phase: this.activePhase,
      summary: given || UpdateSummary.of(nodes) || undefined
    }
    const update = this.make("epic-update", data, nodes)
    Markup.place(phase, update)
    this.log(`${PhaseIds.labelOf(phase)} plan updated${data.summary ? `:  ${data.summary}` : ""}`)
    return this.seenAsOwens(update, forIds)
  }

  /**
   * Request `id` (`r3`, epic `epic-workflow`) into phase `n`'s Requests field, as one labelled block:  `html` (his
   * words, the sender, the screenshots), under the label `r3 · <from>`.
   * - the field is made, after Symptom and its Updated lines (before Goal and Changes), when the phase has none
   * - a block already there for `id` is replaced:  filing a request again moves nothing
   * - URLs in `html` are the page's (`requests/r3/image-1.png`):  a split doc's part holds them as that folder's root
   *   paths (`/epics/seo/requests/r3/image-1.png`, `PlanParts.toPartFrom()`)
   * - SIDE EFFECT:  logs it
   */
  addPhaseRequest(n: number, id: string, from: string, html: string): void {
    const phase = this.phase(n)
    let field = phase.querySelector(':scope > epic-field[name="requests"]')
    if (!field) {
      field = this.make("epic-field", { name: "requests" }, [])
      Markup.place(phase, field)
    }
    const label = `${id} · ${from}`
    for (const block of field.querySelectorAll(":scope > epic-field[label]")) {
      if (block.getAttribute("label")!.split(" · ")[0] === id) block.remove()
    }
    Markup.append(field, [this.make("epic-field", { label }, this.incoming(html))])
    this.log(`${id} filed into ${PhaseIds.labelOf(phase)}`)
  }

  /**
   * Request `requestId` (`r3`) filed into todo or issue `id` (`epic file <epic>#T5 r3`, epic `epic-engine` T88;
   * an issue since T108, `#I5`):  `html`, the request as `Requests.html()` writes it, less its screenshots (their
   * words quoted, the context, a link to its `request.md`), then its pictures, goes at the end of the item's text, and
   * it is marked `requested`;  returns its title.
   * - the quote `add --start` gave it (`Owen:  “...”`) goes, when the request's words hold it:  said once, in full
   * - `undefined` when the todo has the request already (its `request.md` linked):  nothing changes
   * - stamped (`changed`) and flagged UPDATE, as `setDetails()` is;  logged
   * - throws for any other item (a limit included):  a bug report becomes an issue, a feature a todo, bigger a phase
   */
  addItemRequest(id: string, requestId: string, html: string): string | undefined {
    const item = this.item(id)
    if (!(TODO_ID.test(item.id) || ISSUE_ID.test(item.id)) || item.hasAttribute("limit"))
      throw new PlanDocError(
        `${item.id.toUpperCase()} isn't a todo or an issue:  a request is filed into an issue, a todo or a phase`
      )
    // its link, as given or as the writer roots it (`/epics/<epic>/requests/r3/request.md`)
    const link = `requests/${requestId}/request.md`
    if (item.querySelector(`a[href="${link}"], a[href$="/${link}"]`)) return undefined
    const said = squeeze(
      this.incoming(html)
        .map((node) => node.textContent ?? "")
        .join(" ")
    )
    for (const quote of item.querySelectorAll(":scope > p")) {
      const quoted = STARTED_QUOTE.exec(quote.textContent ?? "")?.[1]
      if (quoted !== undefined && said.includes(squeeze(quoted))) quote.remove()
    }
    const title = this.setDetails(item.id, html, { append: true })
    Markup.set<"epic-item">(item, { requested: true })
    this.log(`${requestId} filed into ${item.id.toUpperCase()}`)
    return title

    /** `text` with its runs of white space one space, trimmed:  for comparing words however they wrapped. */
    function squeeze(text: string): string {
      return text.replace(/\s+/g, " ").trim()
    }
  }

  /**
   * Bring the UPDATE blocks up to date, as every edit does (`updateStates()`;  epic `epic-engine` I168);  returns how
   * many things changed.
   * - each block (`<epic-update at>` or `summary`;  never a bare label) is given its id, the next free `up<N>`, after
   *   the highest in the doc (`UPDATE_ID`:  its Seen mark's inbox key)
   * - each body host (an Overview sub-section, a phase, an item, the log) lists the blocks inside it still NEW, in
   *   `to-see`:  `up3@2026-10-27T10:00 up5@...`, each id and its `at` (none:  no attribute)
   *   - new:  not `seen`, and not quiet yet (`PlanDates.isQuiet()`, as of this write);  the page drops the ones that
   *     went quiet since, as it draws
   *   - the SKELETON's, as `to-accept` is:  a folded phase's pen counts them, and the review routes take their
   *     Seen marks (`ReviewInbox.itemIds()`), with the bodies not loaded
   * - a phase's old `changes` (every plan change, counted before I168) goes:  `to-see` says what the pen counts
   * - a new block carrying out Owen's own answer is written seen, never listed (`seenAsOwens()`, I179)
   */
  updateUpdates(): number {
    let changed = 0
    const updates = Array.from(this.document.querySelectorAll(UPDATE_BLOCKS))
    let next = Math.max(0, ...updates.map((update) => (UPDATE_ID.test(update.id) ? Number(update.id.slice(2)) : 0))) + 1
    for (const update of updates) {
      if (UPDATE_ID.test(update.id)) continue
      Markup.set<"epic-update">(update, { id: `up${next++}` })
      changed++
    }
    const waiting = new Map<Element, string[]>()
    for (const update of updates) {
      const at = update.getAttribute("at")
      if (update.hasAttribute("seen") || PlanDates.isQuiet(at, this.now)) continue
      if (this.seenAsOwens(update)) {
        changed++
        continue
      }
      const host = update.parentElement?.closest(CHANGE_HOSTS)
      const token = at ? `${update.id}@${at.trim().replace(" ", "T")}` : update.id
      if (host) waiting.set(host, [...(waiting.get(host) ?? []), token])
    }
    for (const host of this.document.querySelectorAll(CHANGE_HOSTS)) {
      const ids = waiting.get(host)?.join(" ")
      if ((host.getAttribute("to-see") ?? undefined) === ids && !host.hasAttribute("changes")) continue
      if (host.localName === "epic-phase") Markup.set<"epic-phase">(host, { toSee: ids, changes: undefined })
      else Markup.set<"epic-section">(host, { toSee: ids })
      changed++
    }
    return changed
  }

  /**
   * Is Update block `update` OWEN'S OWN ANSWER, carried out (`UpdateMarks.owensAnswer()`, epic `epic-engine` I179)?
   * Then it's no news for him:  stamped `seen` at its own `at`, so it's never orange, never on its phase's pen, and
   * has no Seen to press.
   * - `forIds`:  the items it's for (`updated --for q39`), else the ids it names
   * - returns the line said (`P21:  Update block is Owen's own answer (Q39):  no Seen needed`), logged;  `""`:  news
   *   for Owen, left as it is
   */
  seenAsOwens(update: Element, forIds?: readonly string[]): string {
    const ids = UpdateMarks.owensAnswer(update, forIds)
    if (!ids.length) return ""
    Markup.set<"epic-update">(update, { seen: update.getAttribute("at") ?? PlanTime.clockTime(this.now) })
    const phase = update.closest("epic-phase")
    const where = phase ? PhaseIds.labelOf(phase) : (update.parentElement?.closest("[id]")?.id ?? "the page")
    const said = `${where}:  Update block is Owen's own answer (${ids.join(", ")}):  no Seen needed`
    this.log(said)
    return said
  }

  /**
   * Bring this doc's markup up to today's, as every edit does (`Migrations.everyEdit`:  the cheap markup steps,
   * idempotent);  returns the steps that changed something.
   * - none today (epic `repo-split` Q45 took the old ones);  the rest (`links-agree`) run only on command:
   *   `epic migrate` (`MigrateCommands`)
   * - SIDE EFFECT:  logs them, `migrated:  <step>`
   */
  migrate(): string[] {
    const ran = Migrations.run(this.document, { now: this.now }, undefined, Migrations.everyEdit)
    if (!ran.length) return ran
    this.log(`migrated:  ${ran.join(", ")}`)
    // a step may renumber phases (`whole-phase-numbers`):  the Overview's total names them by number
    this.updateEstimate()
    return ran
  }

  /**
   * UPDATE markers of the phase at place `n`:  every `<epic-update phase="N">` (its number) but a phase's own plan
   * changes (`epic-phase > epic-update`, kept for good):  the bare labels, and the updates to prose.
   */
  updateMarkers(n: number): Element[] {
    const number = PhaseIds.numberOf(this.phase(n))
    return Array.from(this.document.querySelectorAll(`epic-update[phase="${number}"]`)).filter(
      (update) => update.parentElement?.localName !== "epic-phase"
    )
  }

  /**
   * Remove phase `n`'s UPDATE markers (`updateMarkers()`);  a title slot left with plain text goes back to a `title`
   * (as the converter writes a title without markup).
   */
  removeUpdateMarkers(n: number): void {
    for (const marker of this.updateMarkers(n)) {
      const slot = marker.parentElement?.getAttribute("slot") === "title" ? marker.parentElement : null
      marker.remove()
      if (slot && !slot.children.length) this.untitleSlot(slot)
    }
  }

  ////////////////
  // ## Badges (epic `epic-engine` P81)
  ////////////////

  /**
   * A judged item's id chip on a page with badges:  urgent (`flagged`:  URGENT, whatever was judged), or not;
   * returns what it did, `undefined` for nothing.
   * - not urgent takes `severe` off too:  their word beats the judge's
   */
  private setFlagged(item: Element, flagged: boolean): string | undefined {
    const wasRed =
      item.hasAttribute("flagged") ||
      item.hasAttribute("severe") ||
      (item.hasAttribute("urgent") && TODO_ID.test(item.id) && !item.hasAttribute("calm"))
    if (flagged ? item.hasAttribute("flagged") : !wasRed && item.hasAttribute("calm")) return undefined
    // what `epic badges <epic> off` puts back
    if (!item.hasAttribute("calm-before"))
      Markup.set<"epic-item">(item, { calmBefore: item.hasAttribute("calm") ? "yes" : "no" })
    Markup.set<"epic-item">(item, {
      flagged: flagged || undefined,
      calm: !flagged || undefined,
      ...(!flagged && { severe: undefined })
    })
    this.stamp(item)
    return flagged ? "urgent" : "not urgent"
  }

  /**
   * Close item `id` by its badge (`epic badges <epic> close`), logged;  returns the line.
   * - as its badge says, or as a recheck found (`as`:  canceled, its badge saying which)
   * - `badge-closed`:  so turning the badges off reopens it (`clearBadges()`)
   * - through `setItem()`, quietly:  NOT stamped `changed` nor labelled, nor taken up by a phase:  nothing changed
   *   but that nobody needs to look
   * - throws when `closeRefusal()` says no, as `closeObsolete()` does (the caller has checked;  this is the guard)
   */
  closeByBadge(id: string, { as, why }: { as?: ClosedAs; why?: string } = {}): string {
    const item = this.item(id)
    const refusal = this.closeRefusal(id, { tests: true })
    if (refusal) throw new PlanDocError(`${item.id.toUpperCase()} can't close by its badge:  ${refusal}`)
    const status = as ? "canceled" : this.badges.badgeOf(item).closes?.status
    if (!status) throw new PlanDocError(`${item.id.toUpperCase()}:  its badge wouldn't close it`)
    const closedAs = as ?? (status === "canceled" ? "declined" : undefined)
    this.setItem(id, status, { quiet: true })
    Markup.set<"epic-item">(item, { closedAs, badgeClosed: true, takenIn: undefined })
    const reason = why ?? item.getAttribute("judged-why") ?? ""
    const line = `${item.id.toUpperCase()} closed by its badge${as ? ` (${as})` : ""}${reason ? `:  ${reason}` : ""}`
    this.log(line)
    return line
  }

  /**
   * Undo the badges (`epic badges <epic> off`):  each score and flag off, what a badge closed open again, logged.
   * - NOT what they approved since (`review()` took its `badge-closed`);  `calm` as it was before their chip (I435)
   * - the states and badges follow as every edit writes them (`updateStates()`):  the page is drawn as before
   */
  clearBadges(): { cleared: number; reopened: number } {
    let cleared = 0
    let reopened = 0
    for (const item of this.allItems) {
      if (item.hasAttribute("badge-closed")) {
        // its plain UPDATE label took the closed status' word on the next edit (`update-labels`):  plain again
        const label = PlanItem.updateLabelOf(item)
        if (label && label.getAttribute("became") === item.getAttribute("status")) label.removeAttribute("became")
        this.setItem(item.id, "open", { quiet: true })
        reopened++
      }
      const calmBefore = item.getAttribute("calm-before")
      if (calmBefore) Markup.set<"epic-item">(item, { calm: calmBefore === "yes" || undefined, calmBefore: undefined })
      if (item.hasAttribute("care")) cleared++
      else if (!item.hasAttribute("flagged") && !item.hasAttribute("asks-you")) continue
      Markup.set<"epic-item">(item, {
        asksYou: undefined,
        care: undefined,
        doubt: undefined,
        severe: undefined,
        needsYou: undefined,
        judged: undefined,
        judgedWhy: undefined,
        flagged: undefined
      })
    }
    Markup.set(this.page, { badges: undefined, badgesCloseNew: undefined })
    this.log(`item badges off:  ${cleared} scores cleared, ${reopened} reopened`)
    return { cleared, reopened }
  }

  ////////////////
  // ## Items
  ////////////////

  /** Every `<epic-item>`, in page order. */
  get allItems(): Element[] {
    return Array.from(this.document.querySelectorAll("epic-page > epic-section > epic-item"))
  }

  /** The elements in `kind`'s section. */
  protected sectionChildren(kind: ItemKind): Element[] {
    return Array.from(this.findSection(KINDS[kind].section)?.children ?? [])
  }

  /** What `<epic-item>` `item` says, through `Markup.read()`. */
  facts(item: Element): ItemFacts {
    const data = Markup.read<"epic-item">(item)
    return {
      id: item.id,
      title: PlanItem.titleOf(item),
      status: data.status ?? "open",
      changed: data.changed,
      phase: data.phase,
      answered: Boolean(data.answered),
      reviewed: data.reviewed,
      deferred: data.deferred,
      queued: data.queued,
      work: data.work,
      working: Boolean(data.working),
      underway: isUnderway(item),
      bedtime: Boolean(data.bedtime),
      calm: Boolean(data.calm),
      urgent: Boolean(data.urgent),
      requested: Boolean(data.requested),
      limit: Boolean(data.limit),
      fixed: Boolean(data.fixed),
      selfFixed: Boolean(data.selfFixed),
      awaitsPick: PlanItem.awaitsPick(item),
      reviewAs: data.reviewAs,
      handled: data.handled,
      unmerged: data.unmerged
    }
  }

  /**
   * The item with `id` (any case), or `null`.
   * - an old decision's id (`d7`), kept on an answer (`<epic-answer id="d7">`), finds the question holding it:
   *   `close d7`, `Fix D7:` commits still reach it
   */
  findItem(id: string): Element | null {
    const key = String(id).toLowerCase()
    let element = this.document.getElementById(key)
    if (element?.localName === "epic-answer" && OLD_DECISION.test(key)) element = element.closest("epic-item")
    return element?.localName === "epic-item" && element.parentElement?.localName === "epic-section" ? element : null
  }

  /** The item with `id` (any case);  throws when there's none. */
  item(id: string): Element {
    const item = this.findItem(id)
    if (!item) throw new PlanDocError(`no item "${id}"`)
    return item
  }

  /**
   * Add a `kind` item titled `title`;  returns its id (`c3`).
   * - `details`:  HTML, its children (its text, and cards:  `<epic-choices>` ...);  old shapes are turned into
   *   elements on the way in (`IncomingHtml`);  a question's lead, the question as asked, goes in an
   *   `<epic-question>` (P14) unless the HTML has one
   * - `titleHTML`:  `title` is HTML;  with markup, it's a `slot="title"` child
   * - at its section's end, so every section stays in number order (epic `epic-engine` T151);  no item ever moves
   * - a decision is a question born answered (D13):  the next `q` id, `decided`, `answered`, `title` its answer
   * - while a phase is active:  `phase` (its "To review" line lists it) and an UPDATE marker
   * - in bedtime mode (a `/bedtime` run):  `overnight`, for good (the bed icon on its line)
   * - `calm`:  not urgent (yellow, not red, until reviewed):  a judgement call or issue that wouldn't surprise Owen
   * - `urgent`:  a todo that asks Owen to act, red until reviewed, as an open issue is (`followUp()`, I230);
   *   `urgent` on an issue or a call is Owen's Do this (`doThis()`, I232), set by his mark, never by `add`
   * - no `details`:  its body says "What it says on the tin.  Clarify" (`PlanItem.giveBody()`), so it opens and takes a comment
   * - stamped (`stamp()`)
   * - throws on a kind not in `KINDS`;  `calm` on a kind that's never urgent
   */
  addItem(
    kind: string,
    title: string,
    { details, titleHTML = false, calm = false, urgent = false, requested = false }: AddItemOptions = {}
  ): string {
    const id = this.nextId(kind)
    const spec = KINDS[kind as ItemKind]
    if (calm && !CALM_ID.test(id)) throw new PlanDocError(`--calm is for a judgement call or an issue, not a ${kind}`)
    if (requested && kind !== "issue" && kind !== "todo")
      throw new PlanDocError(`--requested is for an issue or a todo, not a ${kind}`)
    const section = this.section(spec.section)
    const heading = titleHTML ? this.titleFromHTML(title) : { title }
    const data: EpicData<"epic-item"> = {
      id,
      title: heading.title,
      status: spec.live,
      phase: this.activePhase,
      answered: kind === "decision",
      ...((spec as { limit?: boolean }).limit && { limit: true }),
      ...(this.bedtime && { overnight: true }),
      ...(calm && { calm: true }),
      ...(urgent && { urgent: true }),
      ...(requested && { requested: true })
    }
    const item = this.make("epic-item", data, heading.slot ? [heading.slot] : [])
    for (const node of this.incoming(details, { question: kind === "question" })) Markup.place(item, node)
    // no details:  "What it says on the tin.  Clarify" as its body, so it opens and takes a comment (epic `epic-engine` I209)
    PlanItem.giveBody(item)
    section.append(item)
    this.stamp(item)
    // a new item is new, not an update:  labelled only while a phase is active, as it always was
    if (this.activePhase) this.markUpdate(item)
    return id
  }

  /**
   * The id the next `kind` item will get (`addItem()`'s):  one past the highest of its LETTER, `t4`.
   * - a todo and a limit share theirs (`t`, epic `epic-engine` P44)
   * - throws on a kind not in `KINDS`
   */
  nextId(kind: string): string {
    if (!isItemKind(kind)) throw new PlanDocError(`kind must be ${Object.keys(KINDS).join(" / ")}, not "${kind}"`)
    const { prefix } = KINDS[kind]
    const pattern = new RegExp(`^${prefix}\\d+$`)
    const ids = this.sectionChildren(kind).filter((item) => pattern.test(item.id))
    return `${prefix}${Math.max(0, ...ids.map((item) => PlanItem.idNumber(item.id))) + 1}`
  }

  /**
   * Answer question `questionId` with `answer` (text), INTO the question (D13);  returns its id (`q3`).
   * - `decided`, `answered`;  the title keeps the question
   * - the answer is an `<epic-answer title="<answer>">`, `details` (HTML) its children, after the question's text
   *   and Choices
   * - answering again replaces the answer in place:  the old one goes into the question's Original Discussion
   *   (`keepOriginal()`), never dropped;  an old decision's id (`d7`) stays on the new answer
   * - `option` (`A`):  that option is the chosen one (`chooseOption()`), of the question's own options or (`choices`,
   *   I8) of the card set at that position, a reply's say;  a question has ONE answer, so a set asked instead of it
   *   (another place's) is chosen no more, but one asked beside it keeps its pick (`dropOtherAnswers()`, I88)
   * - `option` as people see it in a later set (`B2`:  `B` of the 2nd set, epic `epic-engine` I227) names that set,
   *   unless `choices` does
   * - moves among the answered questions, in id order:  open ones stay on top
   * - throws when `questionId` isn't a question
   */
  decide(questionId: string, answer: string, { details, option: given, choices: set }: DecideOptions = {}): string {
    const typed = given === undefined ? undefined : parseSetLetter(given)
    const option = typed ? typed.letter : given
    const choices = set ?? typed?.choices
    const question = this.item(questionId)
    if (!QUESTION_ID.test(question.id)) throw new PlanDocError(`${questionId} isn't a question`)
    const old = question.querySelector(":scope > epic-answer")
    const card = this.make("epic-answer", { title: answer }, this.incoming(details))
    if (old) {
      const id = old.getAttribute("id") ?? undefined
      old.replaceWith(card)
      Markup.set(old, { id: undefined })
      const same = PlanMarkup.bare(old.outerHTML) === PlanMarkup.bare(card.outerHTML)
      // the answer it replaces is kept (headed by its old decision's id, `D7`), unless it said the same
      if (!same) this.keepOriginal(question, [Markup.set(old, { id })])
      Markup.set(card, { id })
    } else Markup.place(question, card)
    if (option) {
      this.dropOtherAnswers(question, this.chooseOption(question, option, choices))
    }
    Markup.set<"epic-item">(question, { status: "decided", answered: true })
    this.stamp(question)
    this.markUpdate(question, "decided")
    return question.id
  }

  /**
   * Mark option `letter` (`A`, `B` ...) of `item` as the one chosen:  `<epic-choices chosen="B">`, on its own card set
   * or (`choices`) the one at that position (`PlanItem.choiceSet()`, I8);  returns that set.
   * - throws when the set has no option with that letter;  never one in its Original Discussion (that's history)
   */
  chooseOption(item: Element, letter: string, choices?: number): Element {
    const want = String(letter).trim().toUpperCase()
    const set = PlanItem.choiceSet(item, choices)
    if (!set || !PlanItem.optionsIn(set).some((option) => option.letter === want))
      throw new PlanDocError(`${item.id.toUpperCase()} has no option ${want}${cardSetWords(choices)}`)
    Markup.set(set, { chosen: want })
    return set
  }

  /**
   * `item`'s options:  `[{ letter, title, recommended }]`;
   * its own card set's, or (`choices`) the one at that position (`PlanItem.choiceSet()`, I8).
   */
  optionCards(item: Element, choices?: number): OptionCard[] {
    return PlanItem.optionsIn(PlanItem.choiceSet(item, choices)).map(({ letter, title, recommended }) => ({
      letter,
      title,
      recommended
    }))
  }

  /**
   * The options of set `choices` of what `id` names (`OptionSets.holderOf()`):  an item's (none given:  its own), a
   * phase's (epic `epic-engine` I227:  its sets counted as the page counts them), a standing set's;  `[]` for none.
   */
  optionCardsOf(id: string, choices?: number): OptionCard[] {
    const holder = new OptionSets(this).holderOf(id)
    if (!holder) return []
    if (holder.kind === "item") return this.optionCards(holder.element, choices)
    return PlanItem.optionsIn(holder.sets[choices ?? 0] ?? null).map(({ letter, title, recommended }) => ({
      letter,
      title,
      recommended
    }))
  }

  /**
   * Set item `id` open, done or canceled;  closed items stay (`canceled` ones struck through).  Returns its title.
   * - "open" means the kind's live status:  a reopened answered question is `decided` again, an unanswered one `open`
   * - stamped (`stamp()`);  it stays in its place (epic `epic-engine` T151)
   * - TAKEN UP (`taken-in`, epic `epic-engine` I128):  an issue or todo closed done while a phase is active is taken
   *   in that phase (`PhaseTakes`);  reopened or canceled, it's taken in none
   * - closed (done or canceled):  every status card still underway finishes (`finishUnderway()`), so it never stays
   *   blue, "Claude is working on it" (epic `epic-engine` I355).  Every way an item closes comes through here:
   *   `epic update ... done`, `epic close`, `epic cancel`, a phase closing its items, an approve, `epic complete`
   * - `quiet`:  a badge's close, or its undo:  no stamp, no label
   * - throws on any other status, or an id the doc doesn't have
   */
  setItem(id: string, status: string, { quiet = false }: { quiet?: boolean } = {}): string {
    if (!(ITEM_STATUSES as readonly string[]).includes(status))
      throw new PlanDocError(`item status must be ${ITEM_STATUSES.join(" / ")}`)
    const item = this.item(id)
    const question = QUESTION_ID.test(item.id)
    let live: "open" | "decided" =
      Object.values(KINDS).find((spec) => new RegExp(`^${spec.prefix}\\d+$`).test(item.id))?.live ?? "open"
    if (question) live = item.hasAttribute("answered") ? "decided" : "open"
    const was = item.getAttribute("status") ?? ""
    // reopened:  closed before, live now (an answered question set open stays decided:  no change)
    const reopened = status === "open" && CLOSED.has(was) && was !== live
    Markup.set<"epic-item">(item, { status: status === "open" ? live : (status as "done" | "canceled") })
    // a test closed has passed:  its "failed → I12" goes (epic `epic-engine` I174)
    if (status === "done") Markup.set<"epic-item">(item, { failed: undefined })
    // closed, it's neither wanted nor waiting for review any more (I232)
    // closed, its queued work is spent too:  `work` stays, the record of what did it
    if (status !== "open")
      Markup.set<"epic-item">(item, {
        fixed: undefined,
        queued: undefined,
        ...(CALM_ID.test(item.id) && { urgent: undefined })
      })
    // open again, it wasn't closed by a badge after all (P81)
    if (status === "open" && item.hasAttribute("badge-closed"))
      Markup.set<"epic-item">(item, { badgeClosed: undefined, closedAs: undefined })
    // a self fix canceled is only canceled;  one reopened is wanted, so its next fix waits for his look (T143)
    if (status !== "done" && item.hasAttribute("self-fixed"))
      Markup.set<"epic-item">(item, { selfFixed: undefined, ...(status === "open" && { urgent: true }) })
    // closed, nobody is on it any more:  every card still underway finishes (epic `epic-engine` I355)
    if (status !== "open") this.finishUnderway(item, status === "done" ? "done" : "noted")
    if (status !== "done") Markup.set<"epic-item">(item, { takenIn: undefined })
    else if (PhaseTakes.isWork(item) && !item.hasAttribute("taken-in")) {
      const active = this.phaseElements.find((phase) => phase.getAttribute("status") === "active")
      if (active) Markup.set<"epic-item">(item, { takenIn: active.id })
    }
    if (quiet) return PlanItem.titleOf(item)
    this.stamp(item)
    this.markUpdate(item, status === "open" ? (reopened ? "reopened" : undefined) : (status as "done" | "canceled"))
    return PlanItem.titleOf(item)
  }

  /**
   * Stamp `item` as changed now:  `changed` (ISO local time, with offset), which `updateStates()` compares with the
   * page's `recent-since`;  during a `/bedtime` run also `bedtime`, until it's reviewed.
   * - `at`:  when, if not now (`review()`'s backfilled date);  `bedtime`:  `false` for a change Owen made
   */
  stamp(item: Element, { at = this.now, bedtime = this.bedtime }: { at?: Date; bedtime?: boolean } = {}): void {
    Markup.set<"epic-item">(item, { changed: PlanTime.isoTime(at), ...(bedtime && { bedtime: true }) })
  }

  /**
   * Flag `item` as changed (once):  an `<epic-update>` in its title, which becomes a `slot="title"` child to hold it
   * (as the converter writes one).
   * - a phase active:  `<epic-update phase="N">`, which `phase N done` takes off with the phase's other labels
   * - none (a standing epic, between phases;  epic `epic-engine` I290):  a label with no phase, which only Owen's ✓
   *   takes off (`dropUpdateLabel()`, I285)
   *   - Owen, 2026-11-15, on epic-engine's I172, fixed by the end-of-turn tidy with no label:
   *     "Shouldn't this have the `updated: fixed` marker?"
   * - `became`:  the change was a status change (epic `epic-engine` T75):  the label says which, `FIXED`;
   *   a later one replaces it, a plain edit (none) keeps it
   */
  markUpdate(item: Element, became?: UpdateBecame): void {
    const n = this.activePhase
    let label = PlanItem.updateLabelOf(item)
    if (!label) {
      label = this.make("epic-update", n ? { phase: n } : {})
      this.titleSlot(item).append(this.document.createTextNode(" "), label)
    }
    if (became) Markup.set<"epic-update">(label, { became })
  }

  ////////////////
  // ## Review
  ////////////////

  /**
   * Mark item `id` reviewed today (`/epic review`, or any session that talked it through with Owen);
   * returns its title.
   * - `reviewed="YYYY-MM-DD"`;  clears `deferred`:  it's been gone through now
   * - the outcome goes in the log, not on the item
   * - `date`:  when it was reviewed, if not today (`backfill`:  the day of the evidence);  the change stamp is that
   *   day too, so a backfill doesn't make old items "recent"
   * - Owen has seen it now:  `bedtime` goes
   */
  review(id: string, { date = this.today }: { date?: string } = {}): string {
    const item = this.item(id)
    // they've looked:  closed on their word now, so turning badges off doesn't reopen it (epic `epic-engine` I435)
    Markup.set<"epic-item">(item, { reviewed: date, deferred: undefined, badgeClosed: undefined })
    this.stamp(item, { at: date === this.today ? this.now : PlanTime.localDay(date), bedtime: false })
    Markup.set(item, { bedtime: undefined })
    return PlanItem.titleOf(item)
  }

  /**
   * Issue or todo `id` was filed from Owen's own words (`<epic-item requested>`, epic `epic-engine` P63;  a todo since
   * T88):  closed by Claude, it turns light orange until he's seen it, never the grey or green of a thing nobody asked for.
   * - `undefined` when it's marked already
   * - throws for an item that isn't an issue or a todo (a limit is nobody's work:  never requested)
   */
  setRequested(id: string): string | undefined {
    const item = this.item(id)
    if (!REQUESTED_ID.test(item.id) || item.hasAttribute("limit"))
      throw new PlanDocError(`${item.id.toUpperCase()} isn't an issue or a todo:  only those are marked requested`)
    if (item.hasAttribute("requested")) return undefined
    // his words after all:  a fix of it waits for his look, light orange (T143)
    Markup.set<"epic-item">(item, { requested: true, selfFixed: undefined })
    return "requested"
  }

  /**
   * Item `id` is urgent (`calm` false) or not (`calm` true):  Owen's click on its id chip, applied (`epic inbox
   * apply`);  returns what it did, for the log (`not urgent`), or `undefined` when it already was.
   * - only a judgement call, an issue, or a todo (not a limit):  throws for any other item, or an id the doc doesn't have
   * - a todo made urgent (`calm` false) is marked `urgent`, red until Owen reviews it, as a follow-up is (I230):
   *   a reminder he flags for himself (epic `epic-engine` T94, r77:  "make a red todo so I can think about it
   *   tomorrow");  its old review mark goes, so it's red now;  `calm` takes it back to yellow
   */
  setCalm(id: string, calm: boolean): string | undefined {
    const item = this.item(id)
    const todo = TODO_ID.test(item.id) && !item.hasAttribute("limit")
    if (!CALM_ID.test(item.id) && !todo)
      throw new PlanDocError(`${item.id.toUpperCase()} is never urgent:  only calls, issues and todos (not a limit)`)
    if (this.badges.mode && item.hasAttribute("care")) return this.setFlagged(item, !calm)
    const red = item.hasAttribute("urgent") && !item.hasAttribute("calm") && !item.hasAttribute("reviewed")
    if (todo && !calm && !red) {
      Markup.set<"epic-item">(item, { urgent: true, calm: undefined, reviewed: undefined })
      this.stamp(item)
      return "urgent"
    }
    if (todo && calm && !item.hasAttribute("urgent")) return undefined
    if (item.hasAttribute("calm") === calm) return undefined
    Markup.set(item, { calm: calm || undefined })
    this.stamp(item)
    return calm ? "not urgent" : "urgent"
  }

  /**
   * Stamp test `id` PREPARED (epic `epic-engine` P51):  Start testing wrote it out for Owen, `place` its place in his
   * order (1 first);  the page opens the prepared tests in that order, and Next test skips straight to them.
   * - logged;  the item's `changed` stamped
   */
  prepareTest(id: string, place: number): void {
    const item = this.item(id)
    Markup.set(item, { prepared: String(place) })
    this.stamp(item)
    this.log(`${item.id.toUpperCase()} prepared for Owen's testing, number ${place}`)
  }

  /**
   * Mark test `id` FAILED, filed as issue `issue` (`i12`):  the red "failed → I12" on its line, `failed="i12"`
   * (epic `epic-engine` I174);  `issue` `undefined` takes the mark off.
   * - the test stays open:  a closed one reopens;  its `changed` stamped
   * - the same attribute an old test run's Failed wrote (`applyTest()`);  closing the test takes it off (`setItem()`)
   * - throws for an item that isn't a manual test, or an issue the doc doesn't have
   * - returns the issue's id, lowercase, or `undefined` when the mark went
   */
  markFailed(id: string, issue: string | undefined): string | undefined {
    const item = this.item(id)
    if (PlanItem.kindOfItem(item) !== "test")
      throw new PlanDocError(`${item.id.toUpperCase()} isn't a manual test:  only a test is marked failed`)
    if (issue === undefined) {
      Markup.set(item, { failed: undefined })
      this.stamp(item)
      return undefined
    }
    const filed = this.item(issue)
    if (PlanItem.kindOfItem(filed) !== "issue")
      throw new PlanDocError(`${filed.id.toUpperCase()} isn't an issue:  a failed test is filed as one (I12)`)
    if (item.getAttribute("status") !== "open") this.setItem(item.id, "open")
    Markup.set(item, { failed: filed.id })
    this.stamp(item)
    return filed.id
  }

  /** Put item `id` off (`deferred`, today):  still outstanding, shown as such next review;  returns its title. */
  defer(id: string): string {
    const item = this.item(id)
    Markup.set(item, { deferred: this.today })
    this.stamp(item)
    return PlanItem.titleOf(item)
  }

  /**
   * Queue `work` for item `id`:  a review decided it should be done, and it isn't yet;  returns its title.
   * - `queued` (today) + `work`;  also marks it reviewed (so `bedtime` goes, as `review()`)
   * - survives sessions:  the next `/epic review` offers it first, `unqueue()` once it's started or dropped
   */
  queue(id: string, work: string): string {
    const item = this.item(id)
    Markup.set(item, { queued: this.today, work: String(work), reviewed: this.today, deferred: undefined })
    this.stamp(item, { bedtime: false })
    Markup.set(item, { bedtime: undefined })
    return PlanItem.titleOf(item)
  }

  /** Take item `id` off the queue (started, or dropped);  it stays reviewed.  Returns its title. */
  unqueue(id: string): string {
    const item = this.item(id)
    Markup.set(item, { queued: undefined, work: undefined })
    this.stamp(item)
    return PlanItem.titleOf(item)
  }

  /**
   * Does a decision (an answered question other than the item itself) link to `#id` in its current text (its
   * Original Discussion doesn't count)?
   */
  linkedFromDecision(id: string): boolean {
    return this.itemsOf("question").some(
      (decision) =>
        decision.id !== id &&
        decision.hasAttribute("answered") &&
        PlanItem.current(decision.querySelectorAll(`a[href="#${id}"]`)).length > 0
    )
  }

  /**
   * Item `item`'s current text (its Original Discussion left out) as text and as HTML (cards as prose, for a page
   * without the elements:  `ItemPicker`), its Original Discussion as text, its recommended option.
   */
  textOf(item: Element): ItemText {
    const current = PlanItem.currentText(item)
    const original = item.querySelector(":scope > epic-original")
    const prose = this.document.createElement("div")
    for (const node of Array.from(current.cloneNode(true).childNodes)) prose.append(PlanItem.asProse(node, PLAIN))
    return {
      details: PlanMarkup.squeeze(this.shownText(current)),
      detailsHtml: prose.innerHTML.trim(),
      original: original ? PlanMarkup.squeeze(original.textContent ?? "") : null,
      recommendation: PlanItem.recommendation(item)
    }
  }

  ////////////////
  // ## Review inbox
  ////////////////

  /**
   * Item `id` as the inbox shows it;  what takes notes as an item does too (`reviewPart()`):
   * an Overview sub-section (`o3`, Q14), kind `overview`;  a phase (`p-epic-migrate`), kind `phase`, its status;
   * the summary (`summary`), kind `summary`, its own text the title (epic `airplane` P2);  a change mark (`ch3`,
   * epic `epic-engine` P30), kind `change`, its words and question the title, `new` or `older`.
   */
  describeItem(id: string): ItemDescription | null {
    const change = this.findChange(id)
    if (change) {
      const status = this.isNewChange(change) ? "new" : "older"
      return { id: String(id).toUpperCase(), kind: "change", status, title: changeTitle(change) }
    }
    if (String(id).toLowerCase() === STAGE_ID) {
      const stage = this.stage
      return {
        id: STAGE_ID.toUpperCase(),
        kind: "stage",
        status: stage,
        title: `Accept ${stage.charAt(0).toUpperCase()}${stage.slice(1)}`
      }
    }
    const part = this.reviewPart(id)
    if (!part) return super.describeItem(id)
    const { element, kind } = part
    const status = kind === "phase" ? (element.getAttribute("status") ?? "todo") : "open"
    const title = kind === "summary" ? summaryText(element) : PlanItem.titleOf(element)
    return { id: String(id).toUpperCase(), kind, status, title }

    /** The summary's own text:  its slotted children (Owen's kept notes, status cards) left out. */
    function summaryText(summary: Element): string {
      const own = Array.from(summary.childNodes).filter(
        (node) => !(PlanMarkup.isElement(node) && node.hasAttribute("slot"))
      )
      return PlanMarkup.squeeze(own.map((node) => node.textContent ?? "").join(""))
    }
  }

  /**
   * Apply one mark Owen SENT from the page, when it's mechanical:
   * returns `{ applied: true, did }`, or `{ applied: false, left }` (why it's left for Claude),
   * plus `gone: true` for an item the doc no longer has (the caller drops its mark).
   * - `approve`:
   *   - an open question:  answered with its recommended option (`decide()`, that option chosen), and reviewed;
   *     none recommended:  left, "needs talk"
   *   - an open judgement call:  closed (accepted);  an open test:  closed (it passed);  both reviewed
   *   - anything else (an open todo, limit or issue;  a closed or answered item):  reviewed
   * - `pick`, from any of the item's card sets (`choices`, by position;  none, its own:  I8) (`pickOption()`):
   *   - that set's option chosen
   *   - a question answered with it (its title the answer), any other item APPROVED with it (as approve)
   *   - reviewed;  the set says when, and what happens next (`chosen-on`, `chosen-note`), in its Choices (I153)
   * - `todo`:  a new todo, "Follow up:  <title>", linking back;  the item reviewed;  a Noted card `Made todo T23 ...`
   * - `next`, a todo's plane:  STARTED now (epic `epic-engine` I314, `START_NOW_*`):  queued with work `now`, a Noted
   *   card `Start now:  ...`;  the session starts an agent on it.  His note asking for a phase:  left, for a NEW phase.
   *   - before I314 (Owen, 2026-10-09):  queued into the first phase still to do, related or not
   * - every card `apply` writes is NOTED, never Done (Owen, 2026-10-10):
   *   it records Owen's choice;  nothing is built yet
   * - `drop`, a todo's x:  canceled (struck through, grey), "dropped by Owen in review" in the log;  reviewed
   * - `skip`, every other note box's x (Owen, 2026-10-09):  nothing to do
   *   - on a TEST it's "no longer applies" (epic `epic-engine` P51, Q53):  canceled, as a test run's Skip did
   *     (`applyTest()`)
   * - a note box's picture (`shot`, P51) goes with its note into Owen's reply
   *   - reviewed, no status card, its state as it was (an open question stays open)
   *   - on a todo it's `drop`
   * - `next`, `drop`, `skip` with a note:  the note kept first, as Owen's reply (`keepNote()`)
   * - `revisit` soon:  left, for Claude to talk over in the chat;  `details`, revisit `now`:  left, an agent's
   *   - a revisit carrying a `pick` ("pick B, but ..."):  left too, NOT answered:  the note may change the pick
   * - an Overview sub-section (`o3`, Q14), a phase (`p3`), the summary (`summary`, epic `airplane` P2)
   *   (`applyToPart()`):
   *   - approve and skip are noted (a skip's note kept)
   *   - todo makes a todo
   *   - the rest as for an item
   * - `new`, a new todo or question Owen asked for from the page (epic `airplane` P2):
   *   made, as `plan-doc add` makes one (`addFromPage()`)
   * - `test`, a test's answer from the page's test run (epic `epic-engine` P4:  `applyTest()`):
   *   passed closes it, failed files an issue, skip cancels it, not now defers it
   * - `accept`, `<epic-stage-button>`'s (`stage`, epic `epic-engine` P29) (`applyAccept()`):  the page moves
   *   on from the stage it ended, `overview` -> `phases` -> `building`;  dropped when the page has moved on already
   * - `defer`, a phase's Defer while the phases are agreed (P29):  moved after the other phases, still to do
   * - `accept` / `reopen` on a change mark (`ch3`, epic `epic-engine` P30;  `applyChange()`):  the change stands
   *   (`accepted`), or its question opens again
   * - `seen` on an update block (`up3`, epic `epic-engine` I168;  `applySeen()`):  stamped `seen`, for everyone
   * - a pick is an option set's whole change (epic `epic-engine` P50;  `OptionSets`):  picks, the pick-one / pick-any
   *   flip, options added, edited and removed;  a phase's set and a standing set (`s-upgrades`) too;  a `closed` set's
   *   mark is left
   * - an applied mark adds ONE log line (`J9 approved:  closed (accepted)`);  the methods it calls stamp the item
   * - an approve carrying Owen's comments in its text (`comments`, epic `epic-engine` I163):  applied as any approve
   *   (a waiting plan accepted), its line saying `, with comments to fold in:  C4, C5`;  the comments stay waiting,
   *   for the session to fold in and answer
   */
  applyMark(mark: PlanMark): MarkResult {
    if (mark.action === "new") return this.addFromPage(mark)
    if (String(mark.id).toLowerCase() === STAGE_ID) return this.applyAccept(mark)
    if (String(mark.id).toLowerCase() === KICKOFF_ID) return this.applyKickoff(mark)
    if (String(mark.id).toLowerCase() === AWAY_ID) return this.applyRead(mark)
    if (String(mark.id).toLowerCase().startsWith(`${AWAY_ID}:`)) return this.applyReadLine(mark)
    if (CHANGE_ID.test(String(mark.id).toLowerCase())) return this.applyChange(mark)
    if (UPDATE_ID.test(String(mark.id).toLowerCase())) return this.applySeen(mark)
    // an Approve or a Do this with a pick beside it (epic `epic-engine` I217):  the pick, then the rest
    const carried = carriedPick(mark)
    if (carried) return this.applyCarried(mark, carried)
    // a pick changing several of its holder's sets (epic `epic-engine` I227):  each set's change on its own
    const changes = mark.action === "pick" ? setPicksOf(mark) : []
    if (changes.length > 1) return this.applyEachSet(mark, changes)
    // a phase's or a standing option set's change (epic `epic-engine` P50):  `OptionSets`
    const options = new OptionSets(this).applyToHolder(mark)
    if (options) return options
    const part = this.reviewPart(mark.id)
    if (part) {
      const result = withCommentsToFold(this.applyToPart(part, mark), mark)
      if (result.applied) this.log(`${String(mark.id).toUpperCase()} ${result.did}`)
      return result
    }
    const item = this.findItem(mark.id)
    if (!item) return { applied: false, gone: true, left: "no such item:  mark dropped" }
    // skipping a todo IS dropping it (its own note box's x is Drop It;  a skip comes from a page drawn before)
    const todoSkip = mark.action === "skip" && PlanItem.kindOfItem(item) === "todo"
    const applied = todoSkip ? { ...mark, action: "drop" as const } : mark
    // his Do this, Make Todo or Revisit on it canceled (epic `epic-engine` I359):  reopened first, as the page drew it
    const reopened = this.reopenForMark(item, mark)
    const result = withReopened(withCommentsToFold(this.applyAction(item, applied), mark), reopened)
    if (result.applied) {
      this.log(`${item.id.toUpperCase()} ${result.did}`)
      this.reviewedAs(item, applied.action === "pick" ? "approve" : applied.action)
    }
    return result
  }

  /**
   * Reopen `item` when it's canceled and `mark` wants it back (`reopensCanceled()`:  Do this, Make Todo, a todo's
   * plane, Revisit, made since it was canceled;  epic `epic-engine` I359);  did it?
   * - Owen, 2026-11-20:  his x canceled I31, his Do this a few seconds later stayed struck through on the page
   * - logs its own line (`I31 reopened:  ...`);  the mark then applies as on an open item
   */
  private reopenForMark(item: Element, mark: PlanMark): boolean {
    if (!reopensCanceled(item.getAttribute("status"), item.getAttribute("changed"), mark)) return false
    const title = this.setItem(item.id, "open")
    this.log(`${item.id.toUpperCase()} reopened:  ${title} -- ${AuthorWords.wantedBack(this.person)}`)
    return true
  }

  /**
   * `mark`, an Approve or a Do this, and the set change it carries (`picked`, a pick mark of its own):  his thumbs
   * up and his pick in the Choices, sent as ONE mark (epic `epic-engine` I217;  Owen, 2026-11-03:  "I should be able
   * to choose and thumbs up at the same time").
   * - the pick first, as a pick mark alone would apply:  a phase's set chosen, so Accept plan takes no recommended
   *   option over it;  an item answered
   * - then the action without it;  on an ITEM an Approve is the pick itself (a pick counts as approve):  nothing more
   * - each logs its own line;  one left (a closed set) is said in the result, the other applied
   */
  private applyCarried(mark: PlanMark, picked: PlanMark): MarkResult {
    const pick = this.applyMark(picked)
    if (mark.action === "approve" && this.findItem(mark.id)) return pick
    const result = this.applyMark(withoutSetChange(mark))
    if (!pick.applied)
      return result.applied ? { ...result, did: `${result.did};  its pick left:  ${pick.left}` } : result
    return result.applied ? { ...result, did: `${pick.did};  ${result.did}` } : pick
  }

  /**
   * Pick mark `mark`, changing several of its holder's sets (`changes`, epic `epic-engine` I227):  each set's change
   * applied as a pick mark of its own, in set order, each logging its own line.
   * - applied when any is;  what's left of the others said after what was done
   */
  private applyEachSet(mark: PlanMark, changes: SetPick[]): MarkResult {
    const base = withoutSetChange(mark)
    const results = changes.map((change) => this.applyMark({ ...base, action: "pick", ...change }))
    const did = results.flatMap((result) => (result.applied ? [result.did] : []))
    const left = results.flatMap((result) => (result.applied ? [] : [result.left]))
    if (!did.length)
      return {
        applied: false,
        left: left.join(";  "),
        ...(results.every((result) => !result.applied && result.gone) && { gone: true })
      }
    return { applied: true, did: [...did, ...left.map((each) => `left:  ${each}`)].join(";  ") }
  }

  /**
   * Record on `item` how Owen's review mark was handled, once Claude applied it, talked it over or did it.
   * - `review-as`:  `approve`, `todo`, `revisit`, `now`, a todo's `next` and `drop`, `skip`
   * - the inbox forgets the mark, the doc keeps it (epic `windows-and-review` P2, Q8):
   *   the record, never drawn on the buttons, which clear;  the id chip shows the result (the fill rule, Q20)
   * - a pick counts as approve;  `now`:  an immediate request (Do Now) done
   * - any other action:  nothing to record
   * - an approve (his ✓) takes the item's UPDATE label off (`dropUpdateLabel()`, I285);  so does a drop (his x):
   *   the item changed by his own hand, nothing new for him to see (epic `epic-engine` I308:  his x on an issue drew
   *   a `CANCELED` label as the page server applied it, a flash after the page had already drawn it closed)
   */
  reviewedAs(item: Element, action: string): void {
    if ((REVIEW_AS as readonly string[]).includes(action)) Markup.set(item, { reviewAs: action as ReviewAs })
    if (action === "approve" || action === "drop") PlanItem.dropUpdateLabel(item)
  }

  /** `applyMark()`'s work on `item`, the log line aside. */
  applyAction(item: Element, mark: PlanMark): MarkResult {
    const { action, when, note, at, result, shot } = mark
    const kind = PlanItem.kindOfItem(item)
    const open = item.getAttribute("status") === "open"
    switch (action) {
      case "approve": {
        if (kind === "question" && open) {
          const option = this.optionCards(item).find((card) => card.recommended)
          if (!option) return { applied: false, left: "needs talk:  no option is marked (recommended)" }
          this.answerWith(item, option)
          return { applied: true, did: `approved:  answered ${option.letter} · ${option.title} (recommended)` }
        }
        // Owen's accept of a fix waiting on him (orange, I232):  closed;  on a Do this not built yet:  no longer wanted
        if (open && item.hasAttribute("fixed")) return { applied: true, did: this.acceptFix(item) }
        if (CALM_ID.test(item.id)) Markup.set<"epic-item">(item, { urgent: undefined })
        return { applied: true, did: `approved:  ${this.approve(item, kind, open)}` }
      }
      case "pick":
        return new OptionSets(this).applyToItem(item, mark)
      case "todo": {
        // an issue's or a call's first button is Do this (I232):  it stays where it is, wanted
        if (CALM_ID.test(item.id)) return this.doThis(item, { note, at, shot })
        const from = { label: item.id.toUpperCase(), link: item.id, what: kind, title: PlanItem.titleOf(item) }
        const todo = this.followUp(from, item, note)
        this.review(item.id)
        this.noteStatus(item.id, filedTodo(todo.id))
        return { applied: true, did: filedDid(todo) }
      }
      case "next": {
        if (note || shot) this.keepNote(item.id, { note: note ?? "", action: "start now", at, shot })
        // his note asks for a phase:  the session makes a NEW one for it (never an unrelated phase to do;  I314)
        if (note && NEW_PHASE.test(note)) return { applied: false, left: START_IN_PHASE }
        this.queue(item.id, START_NOW_WORK)
        this.noteStatus(item.id, PlanMarkup.text(START_NOW_CARD))
        return { applied: true, did: START_NOW_DID }
      }
      case "drop": {
        if (note || shot) this.keepNote(item.id, { note: note ?? "", action: "drop", at, shot })
        this.setItem(item.id, "canceled")
        this.review(item.id)
        return { applied: true, did: `canceled:  ${AuthorWords.droppedBy(this.person)}` }
      }
      case "skip": {
        // a TEST's x (epic `epic-engine` P51):  it no longer applies, as a test run's Skip did
        if (kind === "test") return this.applyTest(item, kind, { result: "skip", note, shot, at })
        if (note || shot) this.keepNote(item.id, { note: note ?? "", action: "skip", at, shot })
        this.review(item.id)
        return { applied: true, did: `skipped:  nothing to do, reviewed${note ? " (his note kept)" : ""}` }
      }
      case "test":
        return this.applyTest(item, kind, { result, note, shot, at })
      default:
        return this.leftForClaude({ action, when, note }, this.pickWords(item.id, mark))
    }
  }

  /**
   * Owen's Do this on `item`, an issue or a judgement call (epic `epic-engine` I232;  Owen, 2026-11-08:  "stay in the
   * issue as above.  When you've done the fix, make it orange so I know to go and review"):  a mark of its own, no todo.
   * - it stays where it is, wanted (`urgent`):  BLUE outlined (`handed`) until handled, reviewed or not (`PlanReader.itemState()`)
   * - closed:  reopened;  `calm` and an earlier `fixed` go, so pressing it again on a fix he doesn't like turns it red
   * - a self fix he had marked before it was fixed:  back for his check, orange (epic `epic-engine` T143)
   * - his note and picture kept on it, his words;  a Noted card says go ahead
   * - `did`:  what the agent does next (`doThisSteps()`)
   * - EXCEPT one fixed AFTER he marked it (`fixedSince()`;  epic `epic-engine` I292):  he pressed Do this while it was
   *   red, and the fix landed before the session took the mark;  it stays fixed, its Fixed card on top, nothing to do
   *   - Owen, 2026-11-15, on I287 showing only "Noted · Go ahead:  fix this here" after its fix merged:
   *     "It's not clear if you are working on this or not"
   */
  private doThis(item: Element, { note, at, shot }: Pick<PlanMark, "note" | "at" | "shot">): MarkResult {
    if (this.fixedSince(item, at)) {
      if (note || shot) this.keepNote(item.id, { note: note ?? "", action: "do this", at, shot })
      // he got to it first, so the fix is his to check (T143)
      if (item.hasAttribute("self-fixed")) {
        this.setItem(item.id, "open")
        this.markFixed(item, PlanItem.titleOf(item))
      }
      return { applied: true, did: `already fixed since you marked it:  nothing to do, still waiting for your review` }
    }
    if (item.getAttribute("status") !== "open") this.setItem(item.id, "open")
    if (note || shot) this.keepNote(item.id, { note: note ?? "", action: "do this", at, shot })
    Markup.set<"epic-item">(item, { urgent: true, calm: undefined, fixed: undefined })
    this.review(item.id)
    this.noteStatus(item.id, PlanMarkup.text("Go ahead:  fix this here"))
    return { applied: true, did: this.doThisSteps(item) }
  }

  /**
   * Whether `item` was fixed or closed AFTER Owen's mark made at `at` (epic `epic-engine` I292):  its Do this then
   * asked for what's done already.
   * - fixed for his review (`fixed`) or closed, and its change stamp (`changed`, set by the fix) later than the mark
   * - a mark with no time, or a fix from before it (he's sending a fix back):  `false`
   */
  private fixedSince(item: Element, at: string | undefined): boolean {
    const finished = item.hasAttribute("fixed") || CLOSED.has(item.getAttribute("status") ?? "")
    const changed = Date.parse(item.getAttribute("changed") ?? "")
    const marked = Date.parse(at ?? "")
    return finished && Number.isFinite(changed) && Number.isFinite(marked) && changed > marked
  }

  /** Owen's accept of the fix on `item` (orange):  closed, reviewed;  returns `inbox apply`'s line. */
  private acceptFix(item: Element): string {
    this.setItem(item.id, "done")
    this.review(item.id)
    return "approved:  closed (fix accepted)"
  }

  /**
   * A test's answer from Owen's TEST RUN on the page (epic `epic-engine` P4):  `result`, maybe his `note` and `shot`.
   * - `passed`:  closed (done), reviewed;  a `failed` from an earlier run goes
   * - `failed`:  a NEW issue, "M3 failed:  <test title>", linking the test, with his note and his screenshot
   *   (an `<img>`, its path from the epic page's folder, as the page's own) (`fileFailure()`)
   *   - the test stays open (a closed one reopens), reviewed, `failed="i42"`,
   *     and a Noted card linking the issue:  linked both ways
   * - `skip`:  it no longer applies:  canceled, reviewed
   * - `notnow`:  he can't do it yet:  stays open, deferred today, so the next run puts it last
   * - his COMMENT (the mark's `note`, any result;  Owen, 2026-10-19:  "it did part of what you asked, I want to
   *   explain how"):  kept on the test as his reply (`keepNote()`, `<epic-reply from="Owen" re="test passed">`);
   *   a failure's in its new issue too, a skip's in the cancel line
   * - his SCREENSHOT (`shot`, any result since 2026-10-22:  the run takes one on every card):  a failure's in its new
   *   issue;  any other answer's in that reply, under his words (a reply of the screenshot alone, with none)
   * - dropped (`gone`) when `item` isn't a test;  left for Claude when the result is none of those
   */
  private applyTest(
    item: Element,
    kind: string,
    { result, note, shot, at }: Omit<PlanMark, "id" | "action">
  ): MarkResult {
    const label = item.id.toUpperCase()
    if (kind !== "test") return { applied: false, gone: true, left: `${label} isn't a test:  its answer dropped` }
    const replyShot = result === "failed" ? undefined : shot
    if (note || replyShot) {
      this.keepNote(item.id, { note: note ?? "", action: TEST_NOTE_AS[result!] ?? "test", at, shot: replyShot })
    }
    switch (result) {
      case "passed":
        if (item.getAttribute("status") !== "done") this.setItem(item.id, "done")
        Markup.set(item, { failed: undefined })
        this.review(item.id)
        return { applied: true, did: `passed (${AuthorWords.run(this.person)})` }
      case "failed": {
        const issue = this.markFailed(item.id, this.fileFailure(item, { note, shot, at }))!
        this.review(item.id)
        const link = `<a href="#${issue}">${issue.toUpperCase()}</a>`
        this.noteStatus(item.id, `Failed in ${AuthorWords.testRun(PlanMarkup.text(this.person))}:  filed as ${link}.`)
        return {
          applied: true,
          did: `failed (${AuthorWords.run(this.person)}):  filed ${issue.toUpperCase()}`,
          filed: issue
        }
      }
      case "skip":
        this.setItem(item.id, "canceled")
        this.review(item.id)
        return {
          applied: true,
          did: `canceled:  no longer applies (${AuthorWords.run(this.person)})${note ? `:  "${PlanMarkup.squeeze(note)}"` : ""}`
        }
      case "notnow":
        this.defer(item.id)
        return { applied: true, did: `not now:  deferred (${AuthorWords.run(this.person)})` }
      default:
        return { applied: false, left: `a test's answer?  ${result}` }
    }
  }

  /**
   * File test `item`'s failure as a new issue, "M3 failed:  <test title>";  its id (`i42`).
   * - its details:  the run and a link back to the test, Owen's note in his words, his screenshot (`shot`, from the
   *   epic page's folder:  the page's own relative path, so it shows in the page and its part alike)
   */
  private fileFailure(item: Element, { note, shot, at }: Pick<PlanMark, "note" | "shot" | "at">): string {
    const label = item.id.toUpperCase()
    const title = PlanItem.titleOf(item)
    const when = PlanTime.clockTime(at ? new Date(at) : this.now)
    const person = PlanMarkup.text(this.person)
    const run = `<p>${AuthorWords.testRun(person)}, ${PlanMarkup.text(when)}:  <a href="#${item.id}">${label}</a> failed.</p>`
    const said = note ? promptHTML(note).replace("<p>", `<p>${AuthorWords.said(person)}  `) : ""
    const alt = `${AuthorWords.screenshot(person)} of ${label}`
    const image = shot ? `<p><img src="${PlanMarkup.text(shot)}" alt="${alt}"></p>` : ""
    return this.addItem("issue", `${label} failed:  ${title}`, { details: `${run}${said}${image}` })
  }

  /**
   * Answer question `item` with option `option` (`optionCards()`'s):  `decide()`, the option chosen (in card set
   * `choices`, by position:  none, the question's own);  reviewed.
   */
  answerWith(item: Element, option: OptionCard, choices?: number): void {
    const set = PlanItem.choiceSet(item, choices)
    const answer = set ? this.answerOfSets(item, set, option.title) : option.title
    this.decide(item.id, answer, { option: option.letter, choices })
    this.review(item.id)
  }

  /**
   * Question `item`'s answer once `set` is picked (`picked`, its option's title):  each set asked beside it, in order,
   * its pick's titles, joined `;  ` (epic `epic-engine` I88:  two sets, two picks, both in the answer).
   * - a set beside it not picked yet:  left out;  one set alone:  `picked`
   */
  answerOfSets(item: Element, set: Element, picked: string): string {
    const answers = PlanItem.setsBeside(item, set).map((each) => {
      if (each === set) return picked
      const letters = (each.getAttribute("chosen") ?? "").split(/\s+/).filter(Boolean)
      const options = PlanItem.optionsIn(each).filter((option) => letters.includes(option.letter))
      return options.map((option) => option.title).join(", ")
    })
    return answers.filter(Boolean).join(";  ")
  }

  /**
   * Question `item` answered from card set `set`:  every set asked INSTEAD of it (in another place:  the question's
   * own when a reply offers new options) is chosen no more;  a set asked beside it keeps its pick (I88).
   */
  dropOtherAnswers(item: Element, set: Element): void {
    const beside = PlanItem.setsBeside(item, set)
    for (const other of PlanItem.choiceSets(item)) if (!beside.includes(other)) Markup.set(other, { chosen: undefined })
  }

  /**
   * Approve `item` (of `kind`, `open` or not) as it stands;  returns what it did, for the log line.
   * - an open judgement call:  closed (accepted);  an open test:  closed (it passed);  both reviewed
   * - anything else (an open todo, limit or issue;  a closed item):  reviewed
   * - NOT Owen's accept of a fix (orange):  `applyAction()`'s, `acceptFix()`
   */
  approve(item: Element, kind: string, open: boolean): string {
    if (open && (kind === "judgement" || kind === "test")) {
      this.setItem(item.id, "done")
      this.review(item.id)
      return `closed (${kind === "test" ? "passed" : "accepted"})`
    }
    this.review(item.id)
    return "reviewed"
  }

  /**
   * A pick (a Choose pill, I8):  option `pick` of `item`'s card set at position `choices`
   * (none:  its own) is the chosen one, `<epic-choices chosen>`, wherever the set sits:
   * its text, a reply, More Details.
   * - a question:  answered with it (`answerWith()`)
   * - any other kind:  APPROVED with it (`approve()`:  an open judgement call closed, accepted;  reviewed)
   * - either way, the set records it (`notePick()`):  `chosen-on` today, `chosen-note` `<what was recorded>;  <what
   *   happens next>`, drawn inside its folded Choices;  NO Noted card (I153;  Owen, 2026-10-29:  "should be part of
   *   the collapsed 'chosen' section");  and the option in the log line
   *   - `outcome` (`choose()`'s, a choice settled in conversation):  in place of what happens next
   * - left for Claude when the item has no such set, or the set no such option
   */
  pickOption(
    item: Element,
    kind: string,
    open: boolean,
    pick: string | undefined,
    choices: number | undefined,
    outcome?: string
  ): MarkResult {
    const set = PlanItem.choiceSet(item, choices)
    if (!set) return { applied: false, left: `no option cards${cardSetWords(choices)}:  can't pick ${pick}` }
    const option = PlanItem.optionsIn(set).find((card) => card.letter === pick)
    if (!option) return { applied: false, left: `no option ${pick}${cardSetWords(choices)}` }
    const where = set.closest(REPLY_TAG) ? " (a reply's options)" : set.closest(MORE_TAG) ? " (More Details')" : ""
    const picked = `${AuthorWords.picked(this.person, option.letter)}:  ${option.title}${where}`
    let did: string
    let recorded: string
    if (kind === "question") {
      this.answerWith(item, option, choices)
      did = picked
      recorded = "recorded as the answer"
    } else {
      this.chooseOption(item, option.letter, choices)
      const approved = this.approve(item, kind, open)
      did = `${picked};  approved:  ${approved}`
      // `closed (accepted)` -> `recorded, the call accepted`;  `closed (passed)` -> `recorded, the test passed`
      const closed = /\((\w+)\)/.exec(approved)?.[1]
      recorded = closed ? `recorded, the ${kind === "judgement" ? "call" : kind} ${closed}` : "recorded"
    }
    this.notePick(item, set, option, `${recorded};  ${outcome ?? this.nextStepWords()}`)
    return { applied: true, did }
  }

  /**
   * Option `letter` of item `id` chosen, as Owen settled it IN CONVERSATION (a reply, the chat), not with the page's
   * Choose pill:  `epic choose seo#J9 A "Owen, 2026-10-06:  'require the parens';  built"`.
   * Returns what it did (`picked A:  ...;  approved:  closed (accepted)`).
   * - exactly what the page's pick does (`pickOption()`, `applyMark()`'s):  that set's `chosen`;  a question answered
   *   with the option's title;  a judgement call (or test) closed, accepted;  an issue, todo or limit reviewed
   *   (still open:  fixing it is its own work);  a Noted card;  reviewed as approved
   * - the set:  `set` (from 1), else the item's LATEST (Claude's last reply's, often), never one in its Original
   *   Discussion
   * - `outcome`:  on the Noted card in place of what happens next, and in the log line
   * - `letter` as people see it in a later set (`B2`:  `B` of the 2nd set, epic `epic-engine` I227) names that set,
   *   unless `set` does
   * - throws when the item has no such set, or the set no such option;  nothing is changed then
   */
  choose(id: string, typed: string, { outcome, set: given }: ChooseOptions = {}): string {
    const shown = parseSetLetter(String(typed))
    const letter = shown?.letter ?? typed
    const set = given ?? (shown?.choices === undefined ? undefined : shown.choices + 1)
    const item = this.item(id)
    const label = item.id.toUpperCase()
    const sets = PlanItem.choiceSets(item)
    if (!sets.length) throw new PlanDocError(`${label} has no option cards to choose from`)
    const choices = set === undefined ? sets.length - 1 : Number(set) - 1
    if (!Number.isInteger(choices) || !sets[choices])
      throw new PlanDocError(`${label} has no card set ${set}:  it has ${sets.length} (--set 1 to ${sets.length})`)
    const open = item.getAttribute("status") === "open"
    const pick = String(letter).trim().toUpperCase()
    const result = this.pickOption(item, PlanItem.kindOf(item.id), open, pick, choices, outcome)
    if (!result.applied) throw new PlanDocError(`${label}:  ${result.left}`)
    this.log(`${label} ${result.did};  settled in conversation${outcome ? `:  ${outcome}` : ""}`)
    this.reviewedAs(item, "approve")
    return result.did
  }

  /**
   * Record Owen's pick from a mark Claude finished without applying it
   * (`inbox done | clear`:  a revisit carrying a pick, "pick B, but ...", talked over or answered by an agent):
   * that set's `chosen` (`chooseOption()`), so his pick stays marked on the page, with its line (`notePick()`).
   * Returns what it did, for the log;  `undefined` when there was nothing to record.
   * - only while the set has NO `chosen` yet:  a `decide --option` after the talk had the last word
   * - never answers or closes the item:  the talk may have changed what happens (Claude's `decide` does that)
   * - NEVER throws:  an item, set or option gone since leaves nothing to record
   */
  keepPick(id: string, { pick, choices }: { pick?: string; choices?: number }): string | undefined {
    const item = this.findItem(id)
    const set = item && pick ? PlanItem.choiceSet(item, choices) : null
    if (!item || !set || set.hasAttribute("chosen")) return undefined
    const option = PlanItem.optionsIn(set).find((card) => card.letter === pick)
    if (!option) return undefined
    this.chooseOption(item, option.letter, choices)
    this.notePick(item, set, option, `recorded after the talk;  ${this.nextStepWords()}`)
    return `${AuthorWords.picked(this.person, option.letter)}:  ${option.title} (kept from the revisit)`
  }

  /**
   * Record Owen's pick ON its card set, not in a Noted card (I153):  `chosen-on` today, `chosen-note` `what`
   * (`recorded as the answer;  waiting for a phase to take it up`), drawn inside the set's folded Choices.
   * - the item's underway card, if any, still turns Noted with the pick's words (`Chose B · <title>:  <what>`):
   *   a spinner is never left running
   */
  notePick(item: Element, set: Element, option: OptionCard, what: string): void {
    Markup.set<"epic-choices">(set, { chosenOn: this.today, chosenNote: what })
    if (this.underwayCard(this.statusHost(item.id))) this.noteStatus(item.id, pickedWords(option, what))
  }

  /**
   * Replace item `id`'s details with `html`, or (`append`) add `html` to them;  returns its title.
   * - for Claude's background agents during `/epic review`:  fuller details (Add Details), or a reply to Owen's
   *   revisit note (an `<epic-reply>`, appended)
   * - its answer, Original Discussion and commits stay;  everything goes where the item's content model lists it:
   *   appended prose at the end of its text (before its Choices and answer), a reply after the other replies
   * - replacing NEVER drops the text it replaces (Owen, 2026-10-04):  its text and cards (Choices, More Details,
   *   replies) move into the item's Original Discussion (`keepOriginal()`);  appending moves nothing
   * - replacing an ANSWERED question's text:
   *   the option chosen before stays chosen when the new options still have its letter
   * - old shapes in `html` (an option grid, a `div.plan-reply`, a Net effect paragraph, a code accordion ...) become
   *   elements (`IncomingHtml`)
   * - a question's new text:  its lead, the question as now asked, in an `<epic-question>` (P14);
   *   the one it replaces goes into the Original Discussion with the rest of the old text
   * - stamped (`changed`) and flagged UPDATE
   */
  setDetails(id: string, html: string, { append = false }: { append?: boolean } = {}): string {
    const item = this.item(id)
    const nodes = this.incoming(html, { question: !append && QUESTION_ID.test(item.id) })
    // the title's words it was given (I209) aren't anyone's text:  gone, never kept as history
    PlanItem.dropTitleBody(item)
    if (!append) {
      const answered = item.querySelector(":scope > epic-answer")
      const chosen = answered ? PlanItem.choicesOf(item)?.getAttribute("chosen") : null
      const replaced = Array.from(item.childNodes).filter((node) => !isKept(node))
      for (const node of replaced) node.remove()
      this.keepOriginal(item, replaced)
      for (const node of nodes) Markup.place(item, node)
      if (chosen && PlanItem.optionsOf(item).some((option) => option.letter === chosen)) this.chooseOption(item, chosen)
    } else for (const node of nodes) Markup.place(item, node)
    this.stamp(item)
    this.markUpdate(item)
    return PlanItem.titleOf(item)

    /** What a rewrite leaves:  slotted children (the title, status cards), the answer, Original Discussion, commits. */
    function isKept(node: Node): boolean {
      return PlanMarkup.isElement(node) && (node.hasAttribute("slot") || KEPT_ON_REWRITE.includes(node.localName))
    }
  }

  /**
   * Add Details, or Clarify (`details --more`):  `html` REPLACES item `id`'s unclear text, in an `<epic-more>` card
   * headed "More Details";  returns its title.
   * - Owen, 2026-11-15 (epic `epic-engine` I301):  "When you `clarify` you can remove 'What it says on the tin' or the
   *   original unclear text.  Change title to 'More Details', not collapsable"
   * - the given body ("_What it says on the tin._  Clarify", `PlanItem.giveBody()`) goes for good:  nobody wrote it
   * - the item's own prose moves into its Original Discussion (`keepOriginal()`), as a rewrite's does:  out of
   *   sight, never lost
   *   - EXCEPT Owen's own words, quoted (`isOwenQuote()`):  they stay on top
   * - its cards stay:  status, Choices, Net effect, code, replies, its answer and commits (every `<epic-*>`)
   * - a second Add Details replaces the card:  the old card's text moves into the Original Discussion too
   * - stamped (`changed`) and flagged UPDATE
   */
  addMore(id: string, html: string): string {
    const item = this.item(id)
    PlanItem.dropTitleBody(item)
    const old = item.querySelector(":scope > epic-more")
    const unclear = Array.from(item.childNodes).filter((node) => PlanItem.isUnclearProse(node))
    for (const node of unclear) node.remove()
    if (old) old.remove()
    this.keepOriginal(item, [...unclear, ...Array.from(old?.childNodes ?? [])])
    Markup.place(item, this.make("epic-more", {}, this.incoming(html)))
    this.stamp(item)
    this.markUpdate(item)
    return PlanItem.titleOf(item)
  }

  /**
   * Condense item `id` after a lot of back and forth:  `html`, Claude's condensed text, REPLACES what the item shows,
   * and everything that was there moves into its Original Discussion, folded (`epic summarize`;  Owen, epic
   * `repo-split` J141:  "(re-)condense the text/conversations in that section ... It gets to be too much to read").
   * Returns its title, and how many blocks moved.
   * - moved, as ONE version (`keepOriginal()`, cards as the prose they said):  its text, every reply (Owen's and
   *   Claude's), More Details, Choices nobody picked, asides, code
   * - stays where it is:
   *   - the question as asked (`<epic-question>`), the answer, Choices with Owen's pick (`chosen`)
   *     - a picked set inside a moved reply is copied out to the item, so the pick still shows;  the reply keeps it too
   *   - Claude's status cards and anything else slotted, the Original Discussion itself, commits
   *   - Owen's marks:  the item's attributes (reviewed, calm, queued ...) are untouched
   * - `html` as `details` takes it (old shapes become elements:  `IncomingHtml`);  a question gets no new
   *   `<epic-question>`:  the one asked stays
   * - stamped (`changed`);  NOT flagged UPDATE:  the item says what it said, shorter
   * - throws for no text, or an item with nothing to condense (its text is the condensed text already)
   */
  condense(id: string, html: string): { title: string; moved: number } {
    const item = this.item(id)
    const nodes = this.incoming(html)
    if (!nodes.some((node) => PlanMarkup.isElement(node) || !PlanMarkup.isBlank(node)))
      throw new PlanDocError(`${id.toUpperCase()}:  the condensed text is empty`)
    // the title's words it was given (I209) aren't anything to condense
    const moved = Array.from(item.childNodes).filter((node) => !staysOnCondense(node) && !PlanItem.isTitleBody(node))
    if (!moved.some((node) => PlanMarkup.isElement(node) || !PlanMarkup.isBlank(node)))
      throw new PlanDocError(`${id.toUpperCase()}:  nothing to condense`)
    PlanItem.dropTitleBody(item)
    const picked = moved.flatMap((node) =>
      PlanMarkup.isElement(node)
        ? Array.from(node.querySelectorAll("epic-choices[chosen]"), (set) => set.cloneNode(true))
        : []
    )
    for (const node of moved) node.remove()
    this.keepOriginal(item, moved)
    for (const node of [...nodes, ...picked]) Markup.place(item, node)
    this.stamp(item)
    return { title: PlanItem.titleOf(item), moved: moved.filter((node) => PlanMarkup.isElement(node)).length }

    /** What condensing leaves:  the rewrite's keepers, the question as asked, and Choices Owen picked from. */
    function staysOnCondense(node: Node): boolean {
      if (!PlanMarkup.isElement(node)) return false
      if (node.hasAttribute("slot") || KEPT_ON_REWRITE.includes(node.localName)) return true
      return node.localName === "epic-question" || (node.localName === "epic-choices" && node.hasAttribute("chosen"))
    }
  }

  /**
   * Where a comment on item `id` sits on the page, as a bullhorn on it would anchor one (`BlockAnchors.js`):  for
   * Owen's revisit note made a COMMENT as Claude takes it (`ReviewInbox.takeWork()`, epic `epic-engine` I200);
   * `null` for anything that takes no note.
   * - an item, a phase, an Overview sub-section:  its own id, its title the label and excerpt
   * - the summary (no id of its own):  the Overview's first summary, `overview#summary-1`, its first words the excerpt
   */
  commentPlaceOf(id: string): CommentPlace | null {
    const part = this.reviewPart(id)
    const element = part?.element ?? this.findItem(id)
    if (!element) return null
    if (part?.kind === "summary") {
      const excerpt = (this.describeItem(id)?.title ?? "").slice(0, EXCERPT_LENGTH).trim()
      return { anchor: `${OVERVIEW_ID}#summary-1`, kind: "summary", label: "Overview", excerpt }
    }
    const title = PlanItem.titleOf(element)
    const kind = !part ? "item" : part.kind === "overview" ? "section" : part.kind
    return { anchor: element.id, kind, label: title, excerpt: title }
  }

  /**
   * Keep Owen's note -- `mark.note`, a mark Claude took and is clearing (`inbox done | clear`) -- in item `id`, as his
   * own reply:  `<epic-reply from="Owen" at="2026-10-06 10:42" re="revisit soon"><p>note</p></epic-reply>`.
   * - a revisit's note to talk over becomes a comment instead (`commentPlaceOf()`, epic `epic-engine` I200):  this
   *   keeps the rest (a pick's "but ...", a picture, a todo's next phase, a test's comment ...)
   * - placed before the first reply dated at or after the note (Claude's answer to it), else after the replies
   * - a note asking for MORE DETAILS (Add Details, revisit now) whose answer is the item's last card, its More Details
   *   (`<epic-more>`, no reply after it):  placed just BEFORE that card, as it came first;  the item draws it folded
   *   (Owen, 2026-10-24, epic `epic-engine` P27:  "my comment should be ABOVE your 'MORE DETAILS'")
   * - a reply from Owen with the same time and note already there:  nothing (`done` after `clear`, a retry)
   * - an Overview sub-section's (Q14):  the same words as a paragraph at its end (a section holds prose only)
   * - a phase's (epic `airplane` P2):  the same reply, in the phase, under its Updated lines (its content model);
   *   the summary's:  under the summary, `<epic-reply slot="notes">`
   * - an item is stamped (`changed`);  no UPDATE flag:  nothing about the item changed but the record
   */
  keepNote(id: string, { note, action, when, at, shot }: KeptNote): void {
    const stamp = PlanTime.clockTime(at ? new Date(at) : this.now)
    const how = action === "revisit" ? `revisit ${when === "now" ? "now" : "soon"}` : action
    const part = this.overviewPart(id)
    if (part) return this.keepNoteInPart(part, { note, stamp, how })
    const host = this.reviewPart(id)?.element ?? this.item(id)
    const replies = Array.from(host.querySelectorAll(":scope > epic-reply"))
    if (replies.some(isSame)) return
    // its pictures' words (epic `epic-engine` P75) each a labelled `<epic-picture>`
    const said = note ? `<p>${withPictures(PlanMarkup.text(note), note)}</p>` : ""
    const alt = AuthorWords.screenshot(PlanMarkup.text(this.person))
    const image = shot ? `<p><img src="${PlanMarkup.text(shot)}" alt="${alt}"></p>` : ""
    const reply = this.make("epic-reply", { from: this.person, at: stamp, re: how }, `${said}${image}`)
    if (host.localName === "epic-summary") reply.setAttribute("slot", NOTES_SLOT)
    const next = replies.find((each) => (each.getAttribute("at") ?? "") >= stamp)
    const answeredBy = PlanDoc.moreAnswering(host, action, when)
    if (answeredBy) answeredBy.before(reply)
    else if (next) next.before(reply)
    else Markup.place(host, reply)
    if (host.localName === "epic-item") this.stamp(host)

    /** Is `reply` this note's already:  a person's, at the same time, saying the same? */
    function isSame(reply: Element): boolean {
      return (
        !ThreadFacts.isAgents(reply) &&
        reply.getAttribute("at") === stamp &&
        reply.querySelector(":scope > p")?.textContent === note.replace(PROMPT_PICTURE, "")
      )
    }
  }

  /**
   * Keep `nodes` -- item `item`'s text being replaced, already out of the doc --
   * in its Original Discussion (`<epic-original>`), made when it has none.
   * Returns `"added"`, `"unchanged"` (a version saying the same is there)
   * or `"empty"` (nothing but whitespace:  no version).
   * - a new `<epic-version>`:  undated while it's the first (as first written);
   *   else `as-of` (default now, `YYYY-MM-DD HH:MM`), in date order
   * - a version holds prose only:  cards become the prose they say (`PlanItem.asProse()`);
   *   ids inside are renamed (`PlanItem.stripIds()`)
   */
  keepOriginal(item: Element, nodes: Node[], { asOf }: OriginalOptions = {}): OriginalResult {
    if (!nodes.some((node) => node.nodeType === 1 || node.textContent?.trim())) return "empty"
    let original = item.querySelector(":scope > epic-original")
    const versions = Array.from(original?.querySelectorAll(":scope > epic-version") ?? [])
    const when = asOf ?? PlanTime.clockTime(this.now)
    const dated = versions.length > 0 || asOf !== undefined
    const version = this.make("epic-version", { asOf: dated ? when : undefined })
    version.append(...nodes.map((node) => PlanItem.asProse(node)))
    PlanMarkup.trimWhitespace(version)
    PlanItem.stripIds(version)
    if (versions.some((other) => PlanMarkup.bare(other.innerHTML) === PlanMarkup.bare(version.innerHTML)))
      return "unchanged"
    if (!original) {
      original = this.make("epic-original", {})
      Markup.place(item, original)
    }
    // oldest first:  the undated first version never sorts after a date
    const later = versions.find((other) => (other.getAttribute("as-of") ?? "") > when)
    if (later) later.before(version)
    else original.append(version)
    return "added"
  }

  /**
   * Put `html` -- item `id`'s earlier text, e.g. recovered from git -- into its Original Discussion, as
   * `keepOriginal()` keeps replaced text;  returns `"added"`, `"unchanged"` or `"empty"`.
   * - `asOf`:  when that text was replaced, `YYYY-MM-DD HH:MM`;  none:  as first written while the item has no
   *   Original Discussion, else now
   * - left out of `html`:  commits (the item keeps its own), and an answer that says what the item's says
   * - an Original Discussion inside `html` (`<epic-original>`, or the old markup's `.plan-original`, since text from
   *   git is in it):  each of its versions kept on its own, with its date
   * - NOT stamped or flagged UPDATE:  restoring history doesn't make an item recent
   */
  restoreOriginal(id: string, html: string, { asOf }: OriginalOptions = {}): OriginalResult {
    const item = this.item(id)
    const box = this.fragment(html)
    const answer = item.querySelector(":scope > epic-answer")
    let result: OriginalResult = "empty"
    for (const nested of Array.from(box.querySelectorAll("epic-original, .plan-original"))) {
      nested.remove()
      for (const version of nested.querySelectorAll("epic-version, .plan-version")) {
        version.querySelector(":scope > h5")?.remove()
        const when = version.getAttribute("as-of") ?? version.getAttribute("data-as-of") ?? undefined
        result = merge(result, this.keepOriginal(item, Array.from(version.childNodes), { asOf: when }))
      }
    }
    const shown = answer && PlanMarkup.bare(this.shownText(PlanItem.asProse(answer.cloneNode(true)) as Element))
    for (const node of Array.from(box.children)) {
      const sameAnswer =
        node.matches("epic-answer, .plan-answer-block") &&
        shown === PlanMarkup.bare(this.shownText(PlanItem.asProse(node) as Element))
      if (node.matches("epic-commit, .plan-commits") || sameAnswer) node.remove()
    }
    return merge(result, this.keepOriginal(item, Array.from(box.childNodes), { asOf }))

    /** The stronger of two results:  added, else unchanged, else empty. */
    function merge(a: OriginalResult, b: OriginalResult): OriginalResult {
      return [a, b].includes("added") ? "added" : [a, b].includes("unchanged") ? "unchanged" : "empty"
    }
  }

  ////////////////
  // ## Status cards
  ////////////////

  /**
   * Claude took Owen's mark on item `id` (or an Overview sub-section, `o3`;  a phase, `p3`;  the summary):
   * a new status card saying what it took the task to be (`reading`, HTML);  returns its title (P13).
   * - `<epic-status slot="status" state="underway" at="2026-10-08 14:20"><p>reading</p></epic-status>`, after its
   *   other status cards:  a later mark adds a new card, the old ones stay
   * - `state`:
   *   - `underway` (the default):  Claude is on it
   *   - `noted`, a card born NOTED (`at` alone):  Claude RECORDED what Owen chose, nothing more
   *     (a pick, a todo made or queued, a new item made:  `inbox apply`;  `noteStatus()`)
   *   - `done`, a card born done:  work Claude did, with no underway card first
   * - `reading`:  inline HTML (wrapped in a `<p>`) or blocks (`<p>`, `<ul>` ...);
   *   plain text goes as it is (`&lt;` for a `<`), shaped by `CardText.structured()`:  a blank line a new paragraph,
   *   `- ` lines bullets (I339)
   * - slotted, so never ordered (`Markup.place()`):  appended;  drawn under Owen's marked note, above the note box
   * - an item is stamped (`changed`), not flagged UPDATE:  a record of a mark, not a change to the item
   * - `quiet`:  not stamped either (`/epic tidy`'s doubtful items)
   * - throws for an id the doc doesn't have, or a reading with no text
   */
  addStatus(id: string, reading: string, { state = "underway", quiet = false }: AddStatusOptions = {}): string {
    const host = this.statusHost(id)
    const blocks = this.statusBlocks(reading)
    if (!blocks.length) throw new PlanDocError(`${id.toUpperCase()}:  a status card needs a reading`)
    const at = PlanTime.clockTime(this.now)
    // whose session wrote it (epic `epic-friend` P2), and which agent (P10):  "Codex (Ana)" to anyone but Ana
    const card = this.make("epic-status", { state, at, from: this.person, agent: this.agent }, blocks)
    card.setAttribute("slot", STATUS_SLOT)
    Markup.place(host, card)
    if (host.localName === "epic-item" && !quiet) this.stamp(host)
    // work taken up again on a fix Owen sent back, or a closed item (epic `epic-engine` I303):  REOPENED
    const reopened = host.localName === "epic-item" && this.reopenTakenUp(host, state)
    // its UPDATE label, if it has one, says so (epic `epic-engine` I295):  `UNDERWAY`, not a bare UPDATE
    const label = !reopened && state === "underway" && host.localName === "epic-item" && PlanItem.updateLabelOf(host)
    if (label) Markup.set<"epic-update">(label, { became: "underway" })
    return PlanItem.titleOf(host)
  }

  /**
   * Claude took up work on `item` again with a status card in `state` (`addStatus()`):  a fix waiting for Owen's
   * review (open, `fixed`), sent back with his Revisit or Send it back, and taken up with an Underway or a Noted card,
   * is REOPENED (`reopenFix()`;  epic `epic-engine` I303);  did it?
   * - Owen, 2026-11-15, on editor's I139 (fixed, then his revisit, then "Noted · Queued:  agent editor-restore ...",
   *   its pill still orange with `FIXED`):  "This pill should be blue, remove `FIXED` and replace with `REOPENED`"
   * - a Done card never reopens:  it's the fix itself (`fixedForReview()` with no underway card)
   * - a CLOSED item keeps its status under a new card (I148's rule):  sending a done todo or an accepted call back is
   *   Do this, which opens it (`doThis()`)
   *   - EXCEPT a self fix he sent back since (epic `epic-engine` T143;  "He can still reopen"):  reopened the same way
   * - the migration `reopened-fixes` reopens the fixes taken up before
   */
  private reopenTakenUp(item: Element, state: string): boolean {
    if (state === "done") return false
    if (this.isSentBackSelfFix(item)) this.setItem(item.id, "open")
    else if (item.getAttribute("status") !== "open" || !item.hasAttribute("fixed") || !CALM_ID.test(item.id))
      return false
    this.reopenFix(item)
    return true
  }

  /** Is `item` a self fix the person came back on, with more than his ✓ or x (`SelfFix.isGotTo()`;  T143)? */
  private isSentBackSelfFix(item: Element): boolean {
    if (!item.hasAttribute("self-fixed") || SETTLING_MARKS.has(item.getAttribute("review-as") ?? "")) return false
    return SelfFix.isGotTo(item, this.readActedOn?.())
  }

  /**
   * Fix `item` was sent back, and Claude is on it again:  not `fixed` (orange) any more but wanted (`urgent`:  blue,
   * `handed` until an underway card makes it `progress`), `calm` off, its label `REOPENED`;  logged.
   * - fixed again, `finishWork()` turns it orange and `FIXED` once more (`markFixed()`)
   * - the migration `reopened-fixes` writes the same (`ReopenedFixes.reopen()`)
   */
  private reopenFix(item: Element): void {
    Markup.set<"epic-item">(item, { fixed: undefined, calm: undefined, urgent: true })
    this.markUpdate(item, "reopened")
    this.log(`${item.id.toUpperCase()} reopened:  sent back, taken up again`)
  }

  /**
   * Item `id`'s work is finished (or an Overview sub-section's ...):  its LATEST underway status card turns
   * `done` (work was done:  an answer written, code changed, a phase built), or `noted` (Claude only RECORDED what
   * Owen chose), stamped `done-at`, its reading kept.  Returns its title.
   * - an EARLIER card still underway finishes with it (`finishUnderway()`):  a "Taken up at once:  agent X is on it"
   *   card, then the agent's own, left the first underway, so the item stayed blue (epic `epic-engine` I355)
   * - `summary` (HTML, as `addStatus()`'s reading) goes under the reading, `slot="summary"`,
   *   when there's something worth saying
   * - an item CLOSED with its card still underway (`epic close`, then `epic update ... done "<summary>"`):  closing
   *   finished the card (`setItem()`), so `summary` goes under it, the latest finished card, never an error
   * - throws when it has no underway card:  `addStatus()` first, or a card born noted (`noteStatus()`)
   */
  finishStatus(id: string, summary?: string, { state = "done" }: { state?: FinishedState } = {}): string {
    const host = this.statusHost(id)
    const card = this.underwayCard(host) ?? this.closedCard(host)
    if (!card)
      throw new PlanDocError(
        `${id.toUpperCase()} has no underway status card:  \`epic update <name>#${id} underway "<reading>"\` first ` +
          `(or \`epic update <name>#${id} noted "<what was recorded>"\` when you only recorded the person's choice)`
      )
    this.finishUnderway(host, state)
    for (const block of this.statusBlocks(summary ?? "")) {
      block.setAttribute("slot", SUMMARY_SLOT)
      card.append(block)
    }
    if (host.localName === "epic-item") this.stamp(host)
    return PlanItem.titleOf(host)
  }

  /**
   * The WORK on item `id` is finished (`epic update <name>#<id> done`;  epic `epic-engine` I148):  its latest underway
   * card turns Done (`finishStatus()`), and an open ISSUE or TODO closes in the same write, as `epic close` does.
   * - closed:  `status="done"`, its phase stamped (`setItem()`;  `taken-in`, `PhaseTakes`), the log's
   *   `I3 closed:  <title>`;  the state that follows (green) is worked out by the edit's `updateStates()`
   * - only the card, the item left as it is:
   *   - a question:  it's decided (`decide`), never done
   *   - a judgement call, a manual test:  Owen closes those (Approve, his test run), so a call he hasn't seen
   *     never turns green on Claude's word
   *   - a `limit` todo:  nothing to do
   *   - an Overview sub-section, a phase, the summary;  an item closed already
   * - an issue or a call Owen asked for with Do this (`urgent`, I232):  it NEVER closes on Claude's word:
   *   fixed, for his review (`fixedForReview()`), so an agent's `done` out of habit still turns it orange
   * - an issue Claude found (epic `epic-engine` T143;  `SelfFix`):  what `fixed` does
   *   - fixed before he got to it:  closed, grey, `FIXED - ` (`selfFixed` answered)
   *   - he got to it first:  orange, for his check
   * - an issue from his words closes, light orange until he's seen it
   * - Before I148 it wrote only the card:  a fixed issue stayed red (repo-split's I65).
   *   The migration `done-cards-close` closes the ones left so.
   * - throws as `finishStatus()` does:  no underway card
   */
  finishWork(id: string, summary?: string): { title: string; closed: boolean; fixed?: boolean; selfFixed?: boolean } {
    const title = this.finishStatus(id, summary)
    const host = this.statusHost(id)
    if (host.localName === "epic-item" && CALM_ID.test(host.id) && host.getAttribute("status") === "open") {
      const isClaudesFind = ISSUE_ID.test(host.id) && !host.hasAttribute("requested")
      if (isClaudesFind || host.hasAttribute("urgent")) {
        const selfFixed = this.markFixed(host, title)
        return selfFixed ? { title, closed: true, selfFixed } : { title, closed: false, fixed: true }
      }
    }
    if (host.localName !== "epic-item" || host.getAttribute("status") !== "open" || !PhaseTakes.isWork(host))
      return { title, closed: false }
    this.setItem(host.id, "done")
    this.log(`${host.id.toUpperCase()} closed:  ${title}`)
    this.fixHandedOn()
    return { title, closed: true }
  }

  /**
   * Claude has fixed issue or judgement call `id`:  Owen's turn to review it, or grey when there's nothing for him
   * (`epic update <name>#<id> fixed ["<what changed>"]`;  epic `epic-engine` I232).  Returns its title.
   * - an issue Claude found, fixed before he got to it:  closed, grey, `FIXED - ` (epic `epic-engine` T143;  `SelfFix`)
   * - the rest stay open, ORANGE, light orange from his own words (`requested`):
   *   Owen's Accept the fix closes it (`acceptFix()`), his Revisit with a note sends it back, red
   * - fixed again when grey already:  only `summary` added
   * - an open TODO is built, not fixed:  it closes, as `done` closes it (`closeBuiltTodo()`;  epic `epic-engine` I446),
   *   light orange from his own words (`requested`) until he's seen it, else green;  its Underway cards end
   *   - why:  an agent that built requested T158 said `fixed`, was refused, and the item stayed Underway, blue
   * - its latest underway card turns Done with `summary` under it;  no underway card:  `summary` is a Done card
   * - throws on anything but an open issue, call or todo, or a self fix:  a question is decided
   */
  fixedForReview(id: string, summary?: string): string {
    const item = this.item(id)
    const alreadyGrey = item.hasAttribute("self-fixed")
    if (!alreadyGrey && TODO_ID.test(item.id) && item.getAttribute("status") === "open")
      return this.closeBuiltTodo(item, summary)
    if (!alreadyGrey && (!CALM_ID.test(item.id) || item.getAttribute("status") !== "open"))
      throw new PlanDocError(
        `${item.id.toUpperCase()}:  only an open issue, judgement call or todo can be marked fixed`
      )
    const title = this.underwayCard(item)
      ? this.finishStatus(item.id, summary)
      : summary
        ? this.addStatus(item.id, summary, { state: "done" })
        : PlanItem.titleOf(item)
    if (!alreadyGrey) this.markFixed(item, title)
    return title
  }

  /**
   * Todo `item` is built (`fixed` said of a todo, I446):  its cards finished, `summary` under them, and it closes,
   * as `finishWork()` closes one.  Returns its title.
   * - no underway card:  `summary` is a Done card
   */
  private closeBuiltTodo(item: Element, summary?: string): string {
    const title = this.underwayCard(item)
      ? this.finishStatus(item.id, summary)
      : summary
        ? this.addStatus(item.id, summary, { state: "done" })
        : PlanItem.titleOf(item)
    this.setItem(item.id, "done")
    this.log(`${item.id.toUpperCase()} closed:  ${title}`)
    this.fixHandedOn()
    return title
  }

  /**
   * `item` is fixed;  logged.  Returns whether it went grey by itself.
   * - Claude found it and Owen hadn't got to it (`SelfFix`, T143):  closed, grey, nothing for him
   * - else it waits for his review:  not "reviewed" any more, so it's on his list again
   * - one waiting already (`fixed`) is never greyed by fixing it again:  why it waits may be gone by then (`reviewed`)
   */
  private markFixed(item: Element, title: string): boolean {
    const label = item.id.toUpperCase()
    if (!item.hasAttribute("fixed") && SelfFix.isTheirsToSkip(item, this.readActedOn?.())) {
      this.setItem(item.id, "done")
      SelfFix.mark(item)
      this.log(`${label} fixed, grey (found by Claude):  ${title}`)
      this.fixHandedOn()
      return true
    }
    // fixed, its queued work is spent:  no longer drawn as queued, and Close all takes it (`work` stays)
    Markup.set<"epic-item">(item, { fixed: true, reviewed: undefined, queued: undefined })
    this.stamp(item)
    this.markUpdate(item, "fixed")
    this.log(`${label} fixed, for review:  ${title}`)
    this.fixHandedOn()
    return false
  }

  /**
   * A fix Owen sent back, whose note was handed on to items now fixed or done, is fixed again (`HandedOnFixes`;  epic
   * `epic-engine` I317):  orange, `FIXED`, its last button Accept the fix;  each stamped and logged.
   * - language's I147:  its Revisit's note became I148, and I147 stayed `REOPENED`, with the x, once I148 was fixed
   */
  private fixHandedOn(): void {
    for (const { id, handedTo } of HandedOnFixes.fixAll(this.document, this.now)) {
      this.stamp(this.item(id.toLowerCase()))
      this.log(`${id} fixed, for review:  what was sent back was fixed as ${handedTo.join(", ")}`)
    }
  }

  /**
   * Claude RECORDED what Owen chose on item `id` (or an Overview sub-section, a phase, the summary):
   * a Noted card, `what` (HTML, one line) saying what was recorded and what happens next.  Returns its title.
   * - its latest underway card, if any, turns `noted` (`finishStatus()`), `what` its summary:
   *   the session took the mark, and recording it was all there was to do
   * - else a card born noted (`addStatus()`)
   * - NOT for work done (an answer written, code changed):  that's `finishStatus()`'s Done
   * - `quiet`:  a card born noted leaves the item's `changed` stamp alone (`addStatus()`)
   */
  noteStatus(id: string, what: string, { quiet = false }: { quiet?: boolean } = {}): string {
    if (this.underwayCard(this.statusHost(id))) return this.finishStatus(id, what, { state: "noted" })
    return this.addStatus(id, what, { state: "noted", quiet })
  }

  /**
   * Why item `id` may NOT be closed as obsolete (`epic close --why`, `/epic tidy`);  `undefined` when it may.
   * - only an open judgement call, issue or todo (`OBSOLETE_ID`):  a question is decided, a manual test run
   * - never one Owen wants (`urgent`), one fixed and waiting for his review (`fixed`), one waiting for his pick,
   *   one Claude is at work on or that has work queued
   * - never one he asked to have done lately (`recentAsk()`), one a tidy found promised and not delivered
   * - `marked`:  the ids (lower case) holding a mark of his not taken yet:  never those
   * - `epic stale` reports this same answer, so an agent needn't try
   * - the ONE rule for "may Claude close this" (epic `epic-engine` I435):  the tidy's and the badges' alike
   *   (`closeObsolete()`, `closeByBadge()`)
   *   - one being worked on, or with a note of theirs not sent (`readHeld`)
   *   - on a page with badges, what waits on them, their words, what they got to (`ItemBadges.holdOf()`)
   * - `tests`:  a manual test may close too:  a recheck found it out of date
   */
  closeRefusal(
    id: string,
    { marked = new Set<string>(), tests = false }: { marked?: ReadonlySet<string>; tests?: boolean } = {}
  ): string | undefined {
    if (!this.hasItem(id)) return "no such item"
    const item = this.item(id)
    const facts = this.facts(item)
    if (QUESTION_ID.test(facts.id)) return "a question:  decide it (`epic decide`)"
    if (!OBSOLETE_ID.test(facts.id) && !(tests && MANUAL_TEST_ID.test(facts.id)))
      return "only judgement calls, issues and todos close this way"
    if (facts.status !== "open") return `already ${facts.status}`
    if (this.hasPromisedCard(item)) return "promised, not delivered:  Owen decides"
    if (facts.urgent) return "Owen asked for it (urgent)"
    if (facts.fixed) return "fixed, waiting for Owen's review"
    if (facts.awaitsPick) return "waiting for Owen's pick"
    if (marked.has(facts.id)) return "Owen's mark on it hasn't been taken"
    if (facts.underway || facts.working) return "being worked on"
    if (facts.queued !== undefined) return "queued work:  `epic unqueue` it first"
    return this.readHeld?.().get(facts.id) ?? this.badges.holdOf(item) ?? this.recentAsk(item, facts)
  }

  /**
   * Why `item` counts as something Owen asked for lately and that's still being acted on, or `undefined`:
   * a Do Now (`review-as="now"`), or his reply the last on it, within `RECENT_ASK_DAYS`.
   * - his reply's date, else the day he reviewed it;  a Do Now with neither counts as recent
   * - an old review is no ask:  it never refuses for that alone
   */
  private recentAsk(item: Element, facts: ItemFacts): string | undefined {
    const replies = Array.from(item.querySelectorAll(":scope > epic-reply"))
    const his = replies.findLast((reply) => !ThreadFacts.isAgents(reply))
    if (facts.reviewAs !== "now" && (his === undefined || his !== replies.at(-1))) return undefined
    const when = his?.getAttribute("at") ?? facts.reviewed
    if (when !== undefined && !this.isWithinDays(when, RECENT_ASK_DAYS)) return undefined
    return "Owen asked for it lately, and it's still being acted on"
  }

  /** Whether `when`, a date or time as the page writes it, is within `days` of `now`;  an unreadable one isn't. */
  private isWithinDays(when: string, days: number): boolean {
    const at = Date.parse(when.replace(" ", "T"))
    return !Number.isNaN(at) && this.now.getTime() - at <= days * 86_400_000
  }

  /** Whether a tidy left `item` a `Promised, not delivered:` card. */
  private hasPromisedCard(item: Element): boolean {
    return Array.from(item.querySelectorAll(":scope > epic-status")).some((card) =>
      (card.textContent ?? "").trim().startsWith(PROMISED_CARD)
    )
  }

  /**
   * Item `id` says it waits for work that's finished, and what it promised never came
   * (`epic update <name>#<id> promised "<what>"`, `/epic tidy`):  a Noted card starting `Promised, not delivered:`,
   * and back on Owen's list, for him to decide.  Returns its title.
   * - not calm, not reviewed, so it's red;  a todo marked `urgent`, which turns a todo red the same way
   * - `closeRefusal()` won't close it while the card is there
   * - `what`:  HTML, as a status card's reading
   * - throws on anything but an open judgement call, issue or todo
   */
  promiseUnkept(id: string, what: string): string {
    const item = this.item(id)
    if (!OBSOLETE_ID.test(item.id) || item.getAttribute("status") !== "open")
      throw new PlanDocError(
        `${item.id.toUpperCase()}:  only an open judgement call, issue or todo can wait on a promise`
      )
    const title = this.addStatus(id, `${PROMISED_CARD}  ${what}`, { state: "noted" })
    const urgent = CALM_ID.test(item.id) ? {} : { urgent: true }
    Markup.set<"epic-item">(item, { calm: undefined, reviewed: undefined, ...urgent })
    this.log(`${item.id.toUpperCase()} promised, not delivered:  ${title}`)
    return title
  }

  /**
   * Close item `id` as obsolete:  done, `why` (plain TEXT, escaped:  a tag in it shows as typed) on a Done card and in
   * the log's line;  returns its title.
   * - a Done card already on it ("Obviated by ..."):  `why` goes under that one, never a second card
   * - not taken up by the active phase (`setItem()`'s `taken-in`):  nothing was built for it
   * - throws when `closeRefusal()` says no (the caller has checked;  this is the guard)
   */
  closeObsolete(id: string, why: string, { marked }: { marked?: ReadonlySet<string> } = {}): string {
    const refusal = this.closeRefusal(id, { marked })
    if (refusal) throw new PlanDocError(`${id.toUpperCase()} can't close as obsolete:  ${refusal}`)
    const reading = PlanMarkup.text(why)
    const item = this.item(id)
    const doneCard = Array.from(item.querySelectorAll(DONE_CARD)).at(-1)
    if (doneCard)
      for (const block of this.statusBlocks(reading)) {
        block.setAttribute("slot", SUMMARY_SLOT)
        doneCard.append(block)
      }
    else this.addStatus(id, reading, { state: "done" })
    const title = this.setItem(id, "done")
    Markup.set<"epic-item">(item, { takenIn: undefined })
    this.log(`${id.toUpperCase()} closed:  ${title} -- ${why}`)
    return title
  }

  /**
   * What happens next to something Owen chose, for a Noted card:
   * `waiting for the next phase, P9 · Name`;  no phase to do:  `waiting for a phase to take it up`.
   */
  nextStepWords(): string {
    const phase = this.phases.find((each) => each.status === "todo")
    return phase ? `waiting for the next phase, P${phase.number} · ${phase.name}` : "waiting for a phase to take it up"
  }

  /**
   * Every status card on `host` still underway turns `state`, stamped `done-at` now;  returns how many.
   * - the ONE place a card stops being underway:  `finishStatus()`, and `setItem()` closing an item, so nothing that
   *   finishes or closes an item leaves it blue, "Claude is working on it" (epic `epic-engine` I355)
   */
  private finishUnderway(host: Element, state: FinishedState): number {
    const cards = Array.from(host.querySelectorAll(UNDERWAY_CARD))
    const doneAt = PlanTime.clockTime(this.now)
    for (const card of cards) Markup.set<"epic-status">(card, { state, doneAt })
    return cards.length
  }

  /**
   * The items left BLUE by a card still underway though their work is finished (epic `epic-engine` I355):
   * an underway card followed by a finished one.  `epic lint` reports them, its `--fix` finishes them.
   * - before I355, `finishStatus()` finished only the latest underway card:  an item taken up at once ("Taken up at
   *   once:  agent X is on it"), then the agent's own card, kept the first underway (codemirror's I8-I11, I26)
   * - NOT a closed item whose LATEST card is underway:  a revisit of it is work too (`itemState()`)
   */
  staleUnderway(): Element[] {
    return this.allItems.filter((item) => {
      const cards = Array.from(item.querySelectorAll(":scope > epic-status"))
      const last = cards.at(-1)
      return Boolean(last) && last!.getAttribute("state") !== "underway" && Boolean(item.querySelector(UNDERWAY_CARD))
    })
  }

  /** Finish the cards `staleUnderway()` finds, each the state of the item's last card;  returns their items' ids. */
  finishStaleUnderway(): string[] {
    return this.staleUnderway().map((item) => {
      const last = Array.from(item.querySelectorAll(":scope > epic-status")).at(-1)!
      this.finishUnderway(item, last.getAttribute("state") === "noted" ? "noted" : "done")
      this.log(`${item.id.toUpperCase()}:  a status card left underway finished (I355)`)
      return item.id
    })
  }

  /** A CLOSED item's latest finished status card, which closing it may have finished (`finishStatus()`), if any. */
  private closedCard(host: Element): Element | undefined {
    if (host.localName !== "epic-item" || !CLOSED.has(host.getAttribute("status") ?? "")) return undefined
    return Array.from(host.querySelectorAll(FINISHED_CARD)).at(-1)
  }

  /** `host`'s latest underway status card, if any. */
  private underwayCard(host: Element): Element | undefined {
    return Array.from(host.querySelectorAll(UNDERWAY_CARD)).at(-1)
  }

  /**
   * What takes status cards:  the Overview sub-section, phase or summary `id` names (`reviewPart()`), else its item;
   * throws when there's neither.
   */
  private statusHost(id: string): Element {
    return this.reviewPart(id)?.element ?? this.item(id)
  }

  /**
   * `html` (a status card's reading or summary) as block elements of this doc:  blocks (`<p>`, `<ul>` ...) as they
   * are, each run of inline content between them in a `<p>`.  None for blank `html`.
   */
  private statusBlocks(html: string): Element[] {
    const blocks: Element[] = []
    let paragraph: Element | undefined
    for (const node of this.incoming(CardText.structured(html))) {
      if (PlanMarkup.isElement(node) && STATUS_BLOCKS.test(node.localName)) {
        blocks.push(node)
        paragraph = undefined
      } else if (!PlanMarkup.isBlank(node) || paragraph) {
        if (!paragraph) blocks.push((paragraph = this.document.createElement("p")))
        paragraph.append(node)
      }
    }
    for (const block of blocks) PlanMarkup.trimWhitespace(block)
    return blocks
  }

  ////////////////
  // ## States
  ////////////////

  /**
   * The whole-doc pass every edit ends with (the command line's `edit()`):  one item's change can change others'
   * standing, so everything is worked out again;  returns how many things it changed.
   * - the page's `recent-since`:  from `recentSince` when it was passed in
   * - each item's `state` (`itemState()`):  what the page colours its id chip by
   * - which phase took each closed item up, from the phases' links (`taken-in`:  `PhaseTakes.stamp()`, I128)
   * - each phase's "To review" field (`updateToReview()`)
   * - the update blocks:  their ids, and each host's `to-see` (`updateUpdates()`, I168)
   * - the change marks:  new ones given their id, time and answer, each host's `to-accept` (`updateChanges()`)
   * - each done phase's `done-at`, from the log when it has none (`updateDoneAt()`, I170)
   * - what's done but not on main yet (`updateLanded()`, I273), when `landing` was handed in
   */
  updateStates(): number {
    let changed = 0
    const page = this.page
    if (this.recentSince !== undefined) {
      const before = page.getAttribute("recent-since")
      Markup.set(page, { recentSince: this.recentSince ?? undefined })
      if (before !== page.getAttribute("recent-since")) changed++
    }
    // first:  a new mark in a phase's text marks its item handled, which its state reads
    changed += this.updateChanges()
    // and what isn't on main yet, which a judgement call's state reads (I273)
    changed += this.updateLanded()
    changed += PhaseTakes.stamp(this.document).length
    this.badges.refresh()
    for (const item of this.allItems) {
      const { badge, item: named, state: coloured } = this.badges.badgeOf(item)
      const state = coloured ?? this.plainState(item)
      const isWritten =
        item.getAttribute("state") === state &&
        (item.getAttribute("badge") ?? undefined) === badge &&
        (item.getAttribute("badge-item") ?? undefined) === named
      if (isWritten) continue
      Markup.set<"epic-item">(item, { state, badge, badgeItem: named })
      changed++
    }
    const badged = !!this.badges.mode
    for (const phase of this.phaseElements) {
      if (phase.hasAttribute("badged") === badged) continue
      Markup.set<"epic-phase">(phase, { badged: badged || undefined })
      changed++
    }
    for (const phase of this.phaseElements) if (this.updateToReview(phase)) changed++
    changed += this.updateUpdates()
    changed += this.updateDoneAt()
    changed += OptionSets.updateOpenCounts(this.phaseElements)
    return changed
  }

  /**
   * Mark what's done but not on main yet, from `landing` (epic `epic-engine` I273;  Owen, 2026-11-14:  "This says it's
   * done, but it's not on main yet.  That should be indicated.");  returns how many marks changed.
   * - `unmerged="<branch>"` on:
   *   - a done phase its commits not on main name (`P28:`), or with one of them listed under it
   *   - an item they name (`editor I55:`), the phase its `work` names, or one listed under it;  a judgement call also
   *     by the phase it was made in (`phase`):  its state reads it (`itemState()`:  a calm call stays blue)
   *     - not once `main` has a commit of that phase from after the call (`landed`, `PlanItem.madeAt()`):  its work is in it
   *       (epic `epic-engine` I439)
   *   - a done or fixed item's last finished status card, whose line then says `not on main yet`
   *   - that item's UPDATE label, when it names a status change (`FIXED`, T75):  its `Not in main` pill
   * - gone again once the work lands;  no `landing` (no git, a test):  nothing changes
   */
  updateLanded(): number {
    const landing = this.landing
    if (!landing) return 0
    const { branch, ids, shas, landed } = landing
    const isOffMain = (host: Element) =>
      Array.from(host.querySelectorAll(":scope > epic-commit")).some((commit) => {
        const listed = commit.getAttribute("sha") ?? ""
        return Boolean(listed) && shas.some((sha) => sha.startsWith(listed) || listed.startsWith(sha))
      })
    const phaseOf = (label: string | undefined) => /^P(\d+(?:\.\d+)?)\b/i.exec(label ?? "")?.[1]
    // a call made in a phase is in that phase's next commit:  on main once main has one of the phase's from after it
    // (epic `epic-engine` I439:  J330-J346 stayed NOT IN MAIN while later P80 work was on the branch alone)
    const isLanded = (item: Element, { phase }: ItemFacts) =>
      (landed?.get(`p${phase}`) ?? -Infinity) > PlanItem.madeAt(item)
    let changed = 0
    const mark = (element: Element, on: boolean) => {
      const value = on ? branch : undefined
      if ((element.getAttribute("unmerged") ?? undefined) === value) return
      Markup.set(element, { unmerged: value })
      changed++
    }
    for (const phase of this.phaseElements) {
      const done = phase.getAttribute("status") === "done"
      mark(phase, done && (ids.has(`p${PhaseIds.numberOf(phase)}`) || isOffMain(phase)))
    }
    for (const item of this.allItems) {
      const facts = this.facts(item)
      const work = phaseOf(facts.work)
      const offMain =
        ids.has(facts.id) ||
        (work !== undefined && ids.has(`p${work}`)) ||
        (JUDGEMENT_ID.test(facts.id) &&
          facts.phase !== undefined &&
          ids.has(`p${facts.phase}`) &&
          !isLanded(item, facts)) ||
        isOffMain(item)
      mark(item, offMain)
      const finished = CLOSED.has(facts.status) || facts.fixed
      const cards = Array.from(item.querySelectorAll(":scope > epic-status"))
      const last = cards.findLast((card) => card.getAttribute("state") === "done")
      for (const card of cards) mark(card, offMain && finished && card === last)
      // its UPDATE label's `Not in main` pill (`FIXED`, T75), on a status change's label only
      const label = PlanItem.updateLabelOf(item)
      if (label) mark(label, offMain && finished && label.hasAttribute("became"))
    }
    return changed
  }

  /**
   * Give each done phase with no `done-at` the time its log says it was done (its last `P3 done` line;  epic
   * `epic-engine` I170):  its Phases chip and circle are green for 3 days after, then grey.  Returns how many.
   * - a phase done before I170 gets it on the page's next write;  `setPhase()` stamps the rest as they're done
   * - no such line:  none (drawn grey);  the log names a phase by its number at the time (`activeWindow()`'s caveat)
   */
  updateDoneAt(): number {
    let changed = 0
    for (const phase of this.phaseElements) {
      if (phase.getAttribute("status") !== "done" || phase.hasAttribute("done-at")) continue
      const said = new RegExp(`^${escapeRegExp(PhaseIds.labelOf(phase))} done\\b`)
      const done = Array.from(this.findSection("log")?.querySelectorAll("epic-event") ?? []).findLast((event) =>
        said.test(event.textContent?.trim() ?? "")
      )
      const at = done?.getAttribute("at")
      if (!at) continue
      Markup.set<"epic-phase">(phase, { doneAt: at })
      changed++
    }
    return changed
  }

  /**
   * Phase `phase`'s "To review" field (`<epic-field name="to-review">`), last:  the items added while it was active
   * (`phase="N"`) still open and not reviewed, not under way, in page order, as marks
   * (`<epic-mark item="j1" link>`, epic `epic-engine` P45:  `<a href="#j1">J1</a>` before);  none:  no field.  Changed?
   */
  updateToReview(phase: Element): boolean {
    const n = PhaseIds.numberOf(phase)
    const old = phase.querySelector(':scope > epic-field[name="to-review"]')
    const items = this.allItems.filter((item) => {
      const facts = this.facts(item)
      if (facts.phase !== n || CLOSED.has(facts.status) || OLD_DECISION.test(facts.id)) return false
      return facts.reviewed === undefined && facts.queued === undefined && !facts.working && !facts.underway
    })
    if (!items.length) {
      old?.remove()
      return Boolean(old)
    }
    // the same marks already, in order (`link=""` and oxfmt's wrapping aside):  unchanged
    const ids = items.map((item) => item.id)
    const marks = old ? Array.from(old.children) : []
    const same =
      marks.length === ids.length &&
      marks.every(
        (mark, at) => mark.localName === MARK && mark.getAttribute("item") === ids[at] && mark.hasAttribute("link")
      )
    if (old && same) return false
    this.setField(phase, "to-review", ids.map((id) => `<${MARK} item="${id}" link></${MARK}>`).join(", "))
    return true
  }

  ////////////////
  // ## Commits
  ////////////////

  /**
   * List commit `sha` (full) under phase `phase` or item `item` (an id), with `sentence`:
   * an `<epic-commit sha>`, oldest first;  replaces the one already there for it.  Returns `"added"` or `"replaced"`.
   * - `base`:  the repo's GitHub page:  the page's `repo`, through which every commit links (`null`:  left as is)
   * - a phase's go after its Done (else Goal), before Files;  an item's at the end
   */
  addCommit(
    { phase, item }: CommitTarget,
    sha: string,
    sentence: string,
    { base = null, repo = null }: CommitOptions = {}
  ): "added" | "replaced" {
    const host = phase !== undefined ? this.phase(phase) : this.item(item!)
    if (base && this.page.getAttribute("repo") !== base) Markup.set(this.page, { repo: base })
    // a child repo's commit links to its own repo;  the page's links the rest
    const own = repo && repo !== this.page.getAttribute("repo") ? repo : undefined
    const entry = this.make("epic-commit", { sha, repo: own }, PlanMarkup.text(sentence))
    const old = PlanCommits.findCommit(host, sha)
    if (old) {
      old.replaceWith(entry)
      return "replaced"
    }
    Markup.place(host, entry)
    return "added"
  }

  /** Is commit `sha` listed under phase `phase` / item `item` already? */
  hasCommit({ phase, item }: CommitTarget, sha: string): boolean {
    return Boolean(PlanCommits.findCommit(phase !== undefined ? this.phase(phase) : this.item(item!), sha))
  }

  /**
   * Fill in commits from the doc's git history:  `log` is `{ sha, subject, repo, time }`s, newest first (`git log`);
   * returns what it added, `{ sha, phase }` / `{ sha, item }` / `{ sha, log }`, oldest first.
   * - each commit also gets its ENTRY IN THE LOG (`logCommit()`, epic `epic-engine` P52):  the Log is the epic's change
   *   log, one `<epic-commit at refs>` per commit
   * - subjects `PlanCommits.parseCommitSubject()` reads:
   *   phase commits (`P3:  Name -- summary`) and item fixes (`Fix I3:  ...`)
   * - only phases and items the doc has;  a commit already listed there is skipped, so it can run again
   * - a commit naming another epic first (`other-epic P7:`) is left out (`epic`)
   * - a phase by its number as people say it (`P11.1:` too, epic `epic-engine` P39)
   * - a phase by its NAME, not its number alone (epic `epic-engine` r17):  phases get renumbered
   *   - `P27:  Pile Drawing` is P27 only while P27 is called Pile Drawing
   *   - a title naming ANOTHER phase is that phase's, from before a renumbering:  left out
   *     (`outline-spell P27:  Doc Review`, once P27 became Pile Drawing)
   *   - a title naming no phase (`P1 follow-up:  more`) goes by its number
   */
  backfillCommits(
    log: Iterable<CommitLogEntry>,
    { base = null, epic, logOnly = false }: BackfillOptions = {}
  ): BackfilledCommit[] {
    const added: BackfilledCommit[] = []
    for (const entry of Array.from(log).reverse()) {
      const { sha, subject, repo } = entry
      const parsed = PlanCommits.parseCommitSubject(subject)
      if (parsed && epic && parsed.epic && parsed.epic !== epic) continue
      const phases = parsed ? this.phasesNamedBy(parsed) : []
      const items = parsed ? parsed.items.filter((id) => this.hasItem(id)) : []
      const targets: CommitTarget[] = [...phases.map((n) => ({ phase: n })), ...items.map((id) => ({ item: id }))]
      for (const target of logOnly ? [] : targets) {
        if (this.hasCommit(target, sha)) continue
        this.addCommit(target, sha, parsed!.sentence, { base, repo })
        added.push({ sha, ...target })
      }
      // the Log:  a commit for a phase or an item here, or one naming this epic first (`epic-engine:  ...` too)
      const refs = [...phases.map((n) => this.phase(n).id), ...items.map((id) => id.toLowerCase())]
      const named = Boolean(epic) && (parsed ? parsed.epic === epic : PlanCommits.namesEpic(subject, epic!))
      if (!refs.length && !named) continue
      const sentence = parsed?.sentence ?? PlanCommits.afterEpic(subject, epic!)
      if (this.logCommit(entry, { sentence, refs }, { base })) added.push({ sha, log: true })
    }
    return added
  }

  /**
   * Add commit `entry` to the Log (epic `epic-engine` P52, J148):  an `<epic-commit sha at refs repo>` holding
   * `sentence`, placed among the log's lines by its time, so the file stays oldest first.  Added?
   * - `refs`:  the phases (by their lasting id, `p-commit-log`) and items (`q56`) it names;  the page draws a chip
   *   for each
   * - `at`:  the commit's own time, to the minute, with its offset (`2026-10-29T11:46-04:00`);  none without one
   * - already there (same sha):  left, so it can run again
   * - its link:  through its own `repo` when that isn't the page's (a peer's commit;  the kit's, on a page whose `repo`
   *   is an old child repo's), else the page's;  the page's own `repo` is never changed here (`base`:  the repo a
   *   commit with none is in)
   */
  logCommit(
    entry: CommitLogEntry,
    { sentence, refs }: { sentence: string; refs: readonly string[] },
    { base = null }: CommitOptions = {}
  ): boolean {
    const section = this.section("log")
    if (PlanCommits.findCommit(section, entry.sha)) return false
    const repo = entry.repo ?? base
    const own = repo && repo !== this.page.getAttribute("repo") ? repo : undefined
    const at = entry.time ? PlanCommits.minutesOf(entry.time) : undefined
    const commit = this.make(
      "epic-commit",
      { sha: entry.sha, at, refs: refs.length ? refs.join(" ") : undefined, repo: own },
      PlanMarkup.text(sentence)
    )
    const when = at ? Date.parse(at) : Number.NaN
    const later = Number.isNaN(when)
      ? undefined
      : Array.from(section.children).find((line) => Date.parse(line.getAttribute("at") ?? "") > when)
    if (later) later.before(commit)
    else section.append(commit)
    return true
  }

  /**
   * The phases a commit is for (`backfillCommits()`):  each number it names whose phase its title names, or whose
   * title names no other phase.
   */
  private phasesNamedBy({ phases, title }: ParsedCommit): number[] {
    const all = this.phases
    return phases.flatMap((number) => {
      const phase = all.find((each) => each.number === number)
      if (!phase) return []
      if (PlanCommits.titleNames(title, phase.name)) return [phase.n]
      const other = all.some((each) => each.name !== phase.name && PlanCommits.titleNames(title, each.name))
      return other ? [] : [phase.n]
    })
  }

  ////////////////
  // ## Log
  ////////////////

  /**
   * Add a REVIEW LINE to the log:  an `<epic-event at>`, local time with its offset (`2026-10-06T08:12-04:00`).
   * - written, never drawn (epic `epic-engine` P52, Q56 C):  the page shows the Log's commits only;  Actual Time
   *   (`activeWindow()`), `done-at` and "last worked on" read these;  `epic log <name>` prints them (`reviewLines()`)
   */
  log(line: string): void {
    this.section("log").append(this.make("epic-event", { at: PlanTime.isoMinutes(this.now) }, PlanMarkup.text(line)))
  }

  /** The log's review lines (`<epic-event>`), oldest first:  each `at` as shown (`2026-10-29 08:59`) and its text. */
  reviewLines(): { at: string; text: string }[] {
    return Array.from(this.findSection("log")?.querySelectorAll(":scope > epic-event") ?? [], (event) => ({
      at: (event.getAttribute("at") ?? "")
        .replace("T", " ")
        .replace(/(\d\d:\d\d)(?::\d\d)?(?:[+-]\d\d:\d\d|Z)?$/, "$1"),
      text: (event.textContent ?? "").replace(/\s+/g, " ").trim()
    }))
  }

  ////////////////
  // ## Future epics
  ////////////////

  /**
   * Make this new doc a future epic (`/epic future <name>`, epic `epic-future`):
   * `<epic-page future>`, no branch or worktree yet.  The element draws its notice and its FUTURE label.
   */
  makeFuture(): void {
    Markup.set(this.page, { future: true, branch: undefined, worktree: undefined })
  }

  /**
   * Make this epic standing (`on`), or an ordinary one again:  `<epic-page standing>` (epic `epic-workflow`).
   * - standing:  open for good;  each phase merges into `main` on its own, and every phase done is NOT done
   *   (the Epics list page, `/epics` and its step label say STANDING, not DONE)
   * - SIDE EFFECT:  logs it
   */
  setStanding(on: boolean): void {
    Markup.set(this.page, { standing: on })
    this.log(on ? "standing:  open for good, each phase merging on its own" : "no longer standing")
  }

  /**
   * Put the page in `stage` (epic `epic-engine` P29):  `<epic-page stage>`, which decides what the page shows;
   * returns whether it changed.
   * - `building` is written too, not dropped:  a page that has been through its stages says so
   * - SIDE EFFECT:  logs it (`stage:  phases (was overview)`)
   */
  setStage(stage: PageStage): boolean {
    const was = this.stage
    if (was === stage && this.page.hasAttribute("stage")) return false
    Markup.set(this.page, { stage })
    this.log(`stage:  ${stage} (was ${was})`)
    return true
  }

  /**
   * The phase at place `n` DEFERRED (its Defer, epic `epic-engine` P29;  its gear's "Defer this phase" since T169):
   * moved after every other phase still to do, still to do itself;  its number changes, its id never.
   * - returns its new place:  `n` when no to-do phase comes after it
   */
  deferPhase(n: number): number {
    const last = this.phaseElements.length
    const landed = PhaseMoves.landing(
      this.phases.map((phase) => phase.status),
      n,
      last
    )
    return landed === n ? n : this.movePhase(n, last)
  }

  /**
   * Move the phase at place `from` to place `to` (epic `epic-engine` P34:  Owen drags it there, or `epic move`);
   * returns the place it landed.
   * - only a phase still TO DO moves, and only among the to-do (and dropped) phases:  they take each other's places,
   *   while a started or done phase keeps its place, and so its number, which its commits and log say
   *   (`PhaseMoves`, epic `epic-engine` I480);  `to` a started phase's place:  the nearest to-do place back
   *   towards `from`
   * - its id stays;  the NUMBERS follow, all at once (`renumberAll()`):  items' `phase`, Updated lines' `of`, every
   *   bare `P5` in the page's words, and every `P5 · <its name>` (`relabelPhaseNames()`);  the record keeps its own
   * - SIDE EFFECT:  logs it
   * - throws for a place out of range, a phase not to do, or no to-do place between
   */
  movePhase(from: number, to: number): number {
    const phases = this.phases
    for (const n of [from, to])
      if (!Number.isInteger(n) || n < 1 || n > phases.length)
        throw new PlanDocError(`move ${from} to ${to}:  no place ${n} (1-${phases.length})`)
    if (from === to) return to
    const said = `move P${phases[from - 1]!.number} to P${phases[to - 1]!.number}`
    const landed = PhaseMoves.landing(
      phases.map((phase) => phase.status),
      from,
      to
    )
    // the one moved not to do, or every place up to `to` a started one's
    if (landed === undefined || landed === from) {
      const started = landed === undefined ? phases[from - 1]! : phases[to - 1]!
      throw new PlanDocError(`${said}:  P${started.number} has started;  only to-do phases move`)
    }
    const before = PhaseNumbers.snapshot(this.document)
    const moving = this.phase(from)
    const name = PlanItem.titleOf(moving)
    PhaseMoves.move(this.phaseElements, from, landed)
    this.renumberAll(before)
    this.log(`P${phases[from - 1]!.number} ${name}:  moved to ${PhaseIds.labelOf(moving)}`)
    return landed
  }

  /**
   * REMOVE the phase at place `n`, never started (its gear's "Remove this phase", epic `epic-engine` T169, applied by
   * `inbox apply`;  or `epic phase <epic>#P5 remove`):  out of the page for good;  returns what it did.
   * - only a phase NOT STARTED:  to do, no commits, no requests filed into it;  anything else throws, changing nothing
   *   - started or built:  `epic phase <epic>#P5 dropped` keeps it, struck through, its number kept
   *   - requests filed into it:  they'd lose where they were filed;  file them elsewhere first
   * - the items queued into it (`work` naming it, `P5 · Name`) go back to unqueued, and stay
   * - links to it (`href="#<its id>"`) become their words:  nothing on the page to land on
   * - the phases after it move up a number, and what names them follows (`renumberAll()`)
   * - its part file goes as the page is written:  nothing loads it any more (`PlanDocFiles.writeDoc()`)
   * - SIDE EFFECT:  logs it
   */
  removePhase(n: number): RemovedPhase {
    const element = this.phase(n)
    const label = PhaseIds.labelOf(element)
    const name = PlanItem.titleOf(element)
    const status = element.getAttribute("status") ?? "todo"
    const said = `remove ${label} ${name}`
    if (status !== "todo")
      throw new PlanDocError(
        `${said}:  it's ${status};  only a phase not started is removed (\`phase ${label} dropped\` keeps it, struck)`
      )
    if (element.querySelector("epic-commit"))
      throw new PlanDocError(
        `${said}:  it has commits;  only a phase not started is removed (\`phase ${label} dropped\`)`
      )
    const requests = Array.from(
      element.querySelectorAll(':scope > epic-field[name="requests"] > epic-field[label]'),
      (block) => block.getAttribute("label")!.split(" · ")[0]!
    )
    if (requests.length)
      throw new PlanDocError(`${said}:  ${requests.join(", ")} filed into it;  file them elsewhere first`)
    const work = `${label} · ${name}`
    const unqueued = this.allItems.filter((item) => item.getAttribute("work") === work).map((item) => item.id)
    for (const id of unqueued) this.unqueue(id)
    for (const link of this.document.querySelectorAll(`a[href="#${element.id}"]`))
      link.replaceWith(...Array.from(link.childNodes))
    const before = PhaseNumbers.snapshot(this.document)
    element.remove()
    this.renumberAll(before)
    this.updateEstimate()
    const back = unqueued.length ? `;  ${unqueued.map((id) => id.toUpperCase()).join(", ")} unqueued` : ""
    this.log(`${label} ${name}:  removed, never started${back}`)
    return { id: element.id, label, name, unqueued }
  }

  /**
   * After phases moved:  everything that names one by NUMBER follows, from `before` (`PhaseNumbers.snapshot()`:
   * each phase's id => its number then), ALL AT ONCE, so a number another phase takes is never renamed twice.
   * - items' and updates' `phase`, Updated lines' `of`, every bare `P5`, `P17-P20`, `P20's` in the page's words
   *   (not another epic's, nor the log's or a quote's):  `PhaseNumbers.follow()`
   * - then the `P5 · <name>` text everywhere (`relabelPhaseNames()`)
   */
  private renumberAll(before: ReadonlyMap<string, string>): void {
    if (PhaseNumbers.follow(this.document, before)) this.relabelPhaseNames()
  }

  /**
   * Every `P8 · <name>` in the page's words and attributes said with the phase's number NOW
   * (`PhaseNumbers.relabelNames()`);  returns how many it changed.
   */
  relabelPhaseNames(): number {
    return PhaseNumbers.relabelNames(this.document)
  }

  /**
   * Name saga `saga` as the one this epic serves, or none (`null`):  `<epic-page saga="<id>">` (epic `epic-workflow`
   * P15);  returns whether it changed.
   * - which ids are sagas is the caller's to check (`Sagas`, `sagas/sagas.json5`):  this doc doesn't know the list
   * - SIDE EFFECT:  logs it, when it changed
   */
  setSaga(saga: string | null): boolean {
    const was = this.saga
    if (was === saga) return false
    Markup.set(this.page, { saga: saga ?? undefined })
    this.log(saga ? `saga:  ${saga}${was ? ` (was ${was})` : ""}` : `no saga (was ${was})`)
    return true
  }

  /**
   * A future epic, planned at last (`/epic <name>` reusing it):  an ordinary epic, on `branch` in `worktree`.
   * Returns whether it was a future one.
   */
  promote({ branch, worktree }: { branch: string | null; worktree: string | null }): boolean {
    if (!this.future) return false
    Markup.set(this.page, { future: false })
    this.setMeta({ branch, worktree })
    this.log("planned:  no longer a future epic")
    return true
  }

  /**
   * The epic's git branch, apart from its id (`epic update <epic> --branch <name>`, epic `epic-engine` I378):
   * `<epic-page branch>`, which `EpicConfig.branchOf()` reads for every verb that finds the branch.
   * - e.g. `from-project` keeps its id when its branch is renamed `from-console`
   */
  setBranch(branch: string): void {
    const was = this.page.getAttribute("branch")
    Markup.set(this.page, { branch })
    this.log(`branch:  ${branch}${was && was !== branch ? ` (was ${was})` : ""}`)
  }

  /** The page's branch and worktree (`null`:  none yet, a future epic). */
  setMeta({ branch, worktree }: { branch: string | null; worktree: string | null }): void {
    Markup.set(this.page, { branch: branch ?? undefined, worktree: worktree ?? undefined })
  }

  ////////////////
  // ## Bedtime
  ////////////////

  /** A `/bedtime` run starts:  bedtime mode on, `phases` (`P3-P6`) what it runs. */
  startBedtime(phases: string): void {
    Markup.set(this.page, { bedtime: phases })
  }

  /** The run is over:  bedtime mode off;  was it on? */
  finishBedtime(): boolean {
    const was = this.bedtime
    Markup.set(this.page, { bedtime: undefined })
    return was
  }

  ////////////////
  // ## While you were out
  ////////////////

  /**
   * Draw "0. While you were out" again (epic `epic-engine` P62):  what Claude did since Owen last pressed Done reading
   * (`<epic-page away-read>`), and what needs him now, from `NightSummary`;  first on the page, before the Overview.
   * - Every edit runs it (`PlanDocFiles.edit()`), bedtime or not (Owen's C3;  J198):  never kept by hand, never stale.
   * - Nothing new since:  no section.
   * - A page that never had one starts counting now:  its history before isn't news.
   * - `isMerged`:  whether a commit is in `main` (`NightSummary`'s);  none, merging isn't mentioned.
   */
  refreshAway(options: SummaryOptions = {}): void {
    // the first time:  counting starts this minute, as every later edit reads it back (so this edit's own work counts)
    const read = this.page.getAttribute("away-read") ?? PlanTime.isoMinutes(this.now)
    Markup.set(this.page, { awayRead: read })
    const summary = NightSummary.of(this, new Date(Date.parse(read) || this.now.getTime()), {
      ...options,
      seen: this.awaySeen
    })
    const old = this.page.querySelector(`:scope > epic-section[kind="${AWAY}"]`)
    if (summary.isEmpty) {
      old?.remove()
      return
    }
    const section = this.make("epic-section", {
      id: AWAY_ID,
      kind: AWAY,
      title: AWAY_TITLE,
      waiting: summary.waiting || undefined
    })
    section.append(...this.awayBody(summary))
    // counted by the lines as drawn:  each in its own colour (I435)
    Markup.set<"epic-section">(section, { news: awayCounts(section) || undefined })
    // its lines' keys on the section itself:  the review inbox reads the skeleton, and the body is a part (I206)
    const lines = Array.from(section.querySelectorAll("epic-away-line[line]"), (line) => line.getAttribute("line"))
    section.setAttribute("lines", lines.join(" "))
    if (old) old.replaceWith(section)
    else Markup.place(this.page, section)
  }

  /**
   * Owen pressed Done reading:  the section goes, and what comes after this moment is the next news.
   * - logs it
   */
  readAway(): void {
    // every line read before now is past the new start:  nothing left to remember (I206)
    Markup.set(this.page, { awayRead: PlanTime.isoMinutes(this.now), awaySeen: undefined })
    this.page.querySelector(`:scope > epic-section[kind="${AWAY}"]`)?.remove()
    this.log("While you were out:  read")
  }

  /**
   * When Owen ticked each line or part of the section Read (epic `epic-engine` I206):  `<epic-page away-seen>`,
   * `<line>=<time>` pairs (`p-x=2026-11-03T14:30 todo=...`), by phase or item id, or a part's (`done`, `fixed`, `asks` ...).
   */
  get awaySeen(): Record<string, string> {
    const seen: Record<string, string> = {}
    for (const pair of (this.page.getAttribute("away-seen") ?? "").split(/\s+/)) {
      const at = pair.indexOf("=")
      if (at > 0) seen[pair.slice(0, at)] = pair.slice(at + 1)
    }
    return seen
  }

  /**
   * Owen ticked line `line` (a phase's or item's id, or a part's:  `done`, `todo`) Read (I206):  remembered with the
   * time, so it leaves the section until it changes again;  the section is drawn again on this edit's write.
   */
  readAwayLine(line: string): void {
    const seen = { ...this.awaySeen, [line]: PlanTime.isoMinutes(this.now) }
    const text = Object.entries(seen)
      .map(([id, at]) => `${id}=${at}`)
      .join(" ")
    Markup.set(this.page, { awaySeen: text })
  }

  /**
   * The section's body:  the bedtime runs' lines, Waiting on you, Under way, What was done, Fixed, to review, Newly
   * opened issues, New manual tests (I277), each line linking its phase or item.
   * - each line and each part's heading an `<epic-away-line>`, with its own Read (I206)
   */
  private awayBody(summary: NightSummary): Node[] {
    const html = (tag: string, ...children: (Node | string)[]) => {
      const element = this.document.createElement(tag)
      element.append(...children)
      return element
    }
    const link = (id: string, text: string) => {
      const anchor = html("a", text)
      anchor.setAttribute("href", `#${id}`)
      return anchor
    }
    // a line about an item ends with a copy of the item's label (`FIXED`, `UNDERWAY` ...), as its title shows it:
    // drawn again on every edit, so it follows the item;  its ✓ hides both at once (`EpicUpdate.isChecked`, I302)
    const line = (key: string, state: AwayState, ...children: (Node | string)[]) => {
      const element = this.make("epic-away-line", { line: key, state })
      element.append(...children)
      return element
    }
    // an item's line, as its row starts:  its number, its badge, its UPDATE label, its title (T149, I435)
    // - on a page with badges, in the row's own colour (`StateFilter.colorOf()`, the counts' rule):  URGENT red
    // - the label a copy of the item's, drawn again on every edit;  its ✓ hides both at once (`EpicUpdate.isChecked`)
    const itemLine = (need: NeedLine, at: number, partState: AwayState) => {
      const item = this.findItem(need.id)
      const badge = item?.getAttribute("badge") ?? undefined
      const state = (this.badges.mode && item && awayStateOf(item)) || partState
      const lead = html("span", `${at + 1}. `, link(need.id, need.label))
      const label = item && PlanItem.updateLabelOf(item)
      // a badge says the word;  only a Not in main pill is still worth saying (P81)
      // nor a FIXED its line already starts with (T143)
      const saidByPrefix = label?.getAttribute("became") === "fixed" && TitlePrefix.wordsOfItem(item!) !== ""
      const saysLabel = !!label && (label.hasAttribute("unmerged") || (!badge && !saidByPrefix))
      const words = badge ? need.title : TitlePrefix.titled(need.title, item)
      const element = line(
        need.id,
        state,
        ...(badge ? [] : [lead, " "]),
        ...(saysLabel ? [label!.cloneNode(true), " "] : []),
        words
      )
      if (badge) {
        lead.setAttribute("slot", "lead")
        element.prepend(lead)
        Markup.set<"epic-away-line">(element, {
          badge,
          badgeItem: item?.getAttribute("badge-item") ?? undefined,
          badgeState: item?.getAttribute("state") ?? undefined
        })
      }
      return element
    }
    const heading = (key: AwayPart, state: AwayState, text: string) => {
      const element = line(key, state, html("b", text))
      element.setAttribute("heading", "")
      return element
    }
    const body: Node[] = summary.lead.map((text) => html("p", text))
    // what needs Owen, a part per kind (I277):  a fix isn't "still to do";  Waiting on you first, then Under way, then What was done (Owen's redirects)
    const needPart = (part: (typeof NEED_PARTS)[number]) => {
      const needs = summary.needs.filter((need) => need.part === part.key)
      if (!needs.length) return
      const lines = needs.map((need, at) => itemLine(need, at, part.state))
      // the heading in its lines' most pressing colour;  `mixed` when they differ, so no colour filter hides it
      const states = new Set(lines.map((each) => each.getAttribute("state") as AwayState))
      const top = AWAY_STATE_ORDER.find((state) => states.has(state)) ?? part.state
      const head = heading(part.key, top, part.title)
      if (states.size > 1) head.setAttribute("mixed", "")
      body.push(head, ...lines)
    }
    needPart(NEED_PARTS[0])
    // done and dropped (I228) alike:  each line says which
    const finished = summary.done.filter((done) => done.status !== "under way")
    const running = summary.done.filter((done) => done.status === "under way")
    // a part of its own (epic `epic-engine` I223):  each line's mark spins, no tick (nothing to read yet)
    if (running.length) {
      body.push(heading("underway", "progress", "Under way"))
      for (const done of running) {
        const element = line(done.id, "progress", link(done.id, done.label))
        element.setAttribute("working", "")
        body.push(element)
      }
    }
    if (finished.length) {
      body.push(heading("done", "recent", "What was done"))
      for (const done of finished) {
        const merged = done.merged === undefined ? "" : done.merged ? ", merged" : ", not merged yet"
        const commit = done.sha ? `  (${done.sha}${merged})` : ""
        const built = done.built ? `:  ${done.built}` : ""
        body.push(line(done.id, "recent", link(done.id, done.label), ` ${done.status}${built}${commit}`))
      }
    }
    for (const part of NEED_PARTS.slice(1)) needPart(part)
    return body
  }

  ////////////////
  // ## Prompt
  ////////////////

  /**
   * Set the prompt that started the plan:  `<epic-prompt>` in the Overview (drawn folded, "Kickoff prompt", P14),
   * after its summary, one `<p>` per paragraph (blank lines split them, single newlines become `<br>`).
   * Replaces any earlier one, an older doc's `<blockquote slot="prompt">` too;  `""` removes it.
   */
  setPrompt(prompt: string | null | undefined): void {
    const overview = this.overview
    const old = overview.querySelector(`:scope > epic-prompt, :scope > [slot="prompt"]`)
    const html = promptHTML(prompt)
    if (!html) {
      old?.remove()
      return
    }
    const made = this.make("epic-prompt", {}, html)
    if (old) old.replaceWith(made)
    else Markup.place(overview, made)
  }

  /**
   * The kickoff box's words, sent from the page (epic `epic-engine` P75):  the Kickoff prompt, as `epic prompt` writes
   * one (`setPrompt()`), its pictures labelled where they were written;  logged.
   * - a page with phases already:  left, the plan is past its kickoff
   */
  private applyKickoff({ action, note }: PlanMark): MarkResult {
    if (action !== "kickoff" || !note?.trim())
      return { applied: false, left: "KICKOFF:  takes a kickoff prompt's words" }
    if (this.phases.length)
      return { applied: false, gone: true, left: "KICKOFF:  the plan has phases already:  dropped" }
    this.setPrompt(note)
    const count = Pictures.picturesOf(note).length
    const did = `Kickoff prompt written from the page${count ? `, ${count} picture${count === 1 ? "" : "s"}` : ""}`
    this.log(did)
    return { applied: true, did }
  }

  ////////////////
  // ## Checking
  ////////////////

  /**
   * Structural problems, as text:  duplicate ids, `#id` links to nowhere (a link in an Original Discussion is
   * history:  skipped), phases without a valid status, change marks naming no item or not stamped
   * (`changeProblems()`), and what `Markup.validate()` finds.
   */
  check(): string[] {
    const problems: string[] = []
    const seen = new Map<string, number>()
    for (const el of this.document.querySelectorAll("[id]")) seen.set(el.id, (seen.get(el.id) ?? 0) + 1)
    for (const [id, count] of seen) if (count > 1) problems.push(`id "${id}" used ${count} times`)
    for (const a of PlanItem.current(this.document.querySelectorAll('a[href^="#"]'))) {
      const id = a.getAttribute("href")!.slice(1)
      if (id && !seen.has(id)) problems.push(`link to missing #${id} ("${(a.textContent ?? "").trim()}")`)
    }
    for (const phase of this.phases)
      if (!isPhaseStatus(phase.status)) problems.push(`P${phase.number} has status "${phase.status}"`)
    problems.push(...this.changeProblems())
    for (const problem of Markup.validate(this.document)) {
      // duplicate ids are counted above, once each
      if (problem.kind !== "duplicate id") problems.push(`${problem.kind}:  ${problem.where} ${problem.message}`)
    }
    return problems
  }

  ////////////////
  // ## Helpers
  ////////////////

  /** A new `<tag>` of the doc, through `Markup.element()`:  the definitions check its data. */
  make<T extends EpicTag>(tag: T, data: EpicData<T>, children?: MarkupContent): Element {
    return Markup.element(this.document, tag, data, children)
  }

  /**
   * Set `phase`'s field `name` (`<epic-field name>`) to `html`:  replaces its children, or a new field in its place;
   * `""` removes it.
   */
  private setField(phase: Element, name: EpicData<"epic-field">["name"], html: string): void {
    const old = phase.querySelector(`:scope > epic-field[name="${name}"]`)
    if (html === "") {
      old?.remove()
      return
    }
    if (old) {
      old.replaceChildren()
      Markup.append(old, this.incoming(html))
      return
    }
    Markup.place(phase, this.make("epic-field", { name }, this.incoming(html)))
  }

  /**
   * `html` (a command's) as nodes of this doc, old shapes turned into elements (`IncomingHtml`).
   * - `question`:  it's a question's text:  its lead, the question as asked, goes in an `<epic-question>`
   */
  private incoming(html: string | undefined, { question = false }: { question?: boolean } = {}): Node[] {
    if (!html?.trim()) return []
    const nodes = IncomingHtml.nodes(this.document, html, { person: this.person, agent: this.agent })
    return question ? IncomingHtml.asQuestion(this.document, nodes) : nodes
  }

  /** `html` parsed into a `<div>` of this doc, out of it. */
  private fragment(html: string): Element {
    const box = this.document.createElement("div")
    box.innerHTML = html
    return box
  }

  /**
   * A title given as HTML:
   * `{ title }` when it's plain text (entities decoded), else `{ slot }`, a `<span slot="title">` holding it.
   */
  private titleFromHTML(html: string): { title?: string; slot?: Element } {
    const box = this.fragment(html)
    if (!box.children.length) return { title: PlanMarkup.squeeze(box.textContent ?? "") }
    const slot = this.document.createElement("span")
    slot.setAttribute("slot", "title")
    slot.append(...Array.from(box.childNodes))
    return { slot }
  }

  /** `element`'s `slot="title"` child:  made from its `title` (which goes) when it has none. */
  private titleSlot(element: Element): Element {
    const found = element.querySelector(':scope > [slot="title"]')
    if (found) return found
    const slot = this.document.createElement("span")
    slot.setAttribute("slot", "title")
    slot.textContent = element.getAttribute("title") ?? ""
    element.removeAttribute("title")
    element.prepend(slot)
    return slot
  }

  /** A title slot holding plain text only, back into its parent's `title`. */
  private untitleSlot(slot: Element): void {
    const host = slot.parentElement!
    host.setAttribute("title", PlanMarkup.squeeze(slot.textContent ?? ""))
    slot.remove()
    Markup.set(host, {})
  }

  /**
   * `element`'s text as a reader sees it:  its own text, the headings its elements draw too (a card's, a Net effect's
   * label ...:  `PlanItem.asProse()`, plain).
   */
  private shownText(element: Element): string {
    const copy = element.cloneNode(true) as Element
    const prose = this.document.createElement("div")
    for (const node of Array.from(copy.childNodes)) prose.append(PlanItem.asProse(node, PLAIN))
    return prose.textContent ?? ""
  }

  /** The Overview sub-section `id` names (`o3`, any case), or `null`. */
  private overviewPart(id: string): Element | null {
    const key = String(id).toLowerCase()
    if (!OVERVIEW_PART_ID.test(key)) return null
    const part = this.document.getElementById(key)
    return part?.localName === "epic-section" && part.getAttribute("kind") === "overview-part" ? part : null
  }

  /**
   * What takes review notes as an item does, but isn't one, by its inbox id:  an Overview sub-section (`o3`, Q14), a
   * phase (`p3`) or the summary (`summary`:  it has no id of its own;  epic `airplane` P2);  `null` for anything else.
   * - with how a todo or a note names it:  `label` (`P3`, `the summary`), `what` it is in words, `title`,
   *   and `link` (its `#id`;  the summary's is the Overview's)
   */
  private reviewPart(id: string): ReviewPart | null {
    const key = String(id).toLowerCase()
    const part = this.overviewPart(key)
    if (part) {
      const title = PlanItem.titleOf(part)
      return {
        id: key,
        element: part,
        kind: "overview",
        label: key.toUpperCase(),
        link: key,
        what: "overview section",
        title
      }
    }
    if (key === SUMMARY_ID) {
      const summary = this.document.querySelector("epic-page > epic-overview > epic-summary")
      if (!summary) return null
      const label = "the summary"
      return { id: key, element: summary, kind: "summary", label, link: OVERVIEW_ID, what: "Overview", title: label }
    }
    const phase = PhaseIds.isPhaseId(key) ? this.phaseById(key) : undefined
    if (!phase) return null
    const label = PhaseIds.labelOf(phase)
    const title = `${label} · ${PlanItem.titleOf(phase)}`
    return { id: key, element: phase, kind: "phase", label, link: phase.id, what: "phase", title }
  }

  /**
   * A mark on what takes notes but isn't an item
   * (`reviewPart()`:  an Overview sub-section, Q14;  a phase or the summary, epic `airplane` P2):
   * - approve is noted (none of them has review marks:  the log says it)
   * - skip (the note box's x, Owen, 2026-10-09) too:  nothing to do;  its note kept (`keepNote()`), when typed
   * - todo makes a todo linking back, and a Noted status card on it
   *   - EXCEPT on a phase:  its first pill is "Do this" (epic `epic-engine` I181;  Owen, 2026-10-29:  "it's already a
   *     phase, you wouldn't make it a todo"):  a go-ahead, noted on it (his note kept), for Claude to build it
   * - pick isn't for them
   * - revisit and details are Claude's, as for an item
   */
  private applyToPart(part: ReviewPart, mark: PlanMark): MarkResult {
    const { action, when, note, at, to } = mark
    switch (action) {
      case "approve":
        // a phase whose build plan waits, or is held (I221):  Accept plan (P33)
        if (part.kind === "phase" && PLAN_ASKED.has(part.element.getAttribute("plan") ?? "")) {
          const took = this.acceptPlan(part.element)
          return { applied: true, did: `plan accepted:  build it${took}` }
        }
        return { applied: true, did: "approved" }
      case "skip":
        if (note) this.keepNote(part.id, { note, action: "skip", at })
        return { applied: true, did: `skipped:  nothing to do${note ? " (his note kept)" : ""}` }
      case "todo": {
        if (part.kind === "phase") {
          if (note) this.keepNote(part.id, { note, action: "do this", at })
          this.noteStatus(part.id, PlanMarkup.text("Go ahead:  Owen wants this phase built"))
          return { applied: true, did: `go ahead:  build it${note ? " (his note kept)" : ""}` }
        }
        const todo = this.followUp(part, part.element, note)
        this.noteStatus(part.id, filedTodo(todo.id))
        return { applied: true, did: filedDid(todo) }
      }
      case "pick":
        return { applied: false, left: `${part.label} (${part.what}):  can't pick ${mark.pick}` }
      case "move": {
        if (part.kind !== "phase" || !to)
          return { applied: false, left: `${part.label} (${part.what}):  only a phase moves` }
        const from = this.phaseElements.indexOf(part.element) + 1
        try {
          this.movePhase(from, Math.min(to, this.phaseElements.length))
        } catch (error) {
          if (!(error instanceof PlanDocError)) throw error
          return { applied: false, gone: true, left: `${part.label}:  ${error.message}:  dropped` }
        }
        return { applied: true, did: `moved:  now ${PhaseIds.labelOf(part.element)}` }
      }
      case "hold": {
        if (part.kind !== "phase") return { applied: false, left: `${part.label} (${part.what}):  only a phase holds` }
        if (part.element.getAttribute("status") === "done")
          return { applied: false, gone: true, left: `${part.label}:  built already, nothing to hold:  dropped` }
        this.holdPlan(part.element)
        return { applied: true, did: "on hold:  paused, not built till its plan is accepted again" }
      }
      case "remove": {
        if (part.kind !== "phase")
          return { applied: false, left: `${part.label} (${part.what}):  only a phase is removed` }
        try {
          const removed = this.removePhase(this.phaseElements.indexOf(part.element) + 1)
          const back = removed.unqueued.length
            ? `;  ${removed.unqueued.map((id) => id.toUpperCase()).join(", ")} unqueued`
            : ""
          return { applied: true, did: `removed:  never started, out of the page${back}` }
        } catch (error) {
          if (!(error instanceof PlanDocError)) throw error
          return { applied: false, gone: true, left: `${part.label}:  ${error.message}:  dropped` }
        }
      }
      case "defer": {
        if (part.kind !== "phase") return { applied: false, left: `${part.label} (${part.what}):  only a phase defers` }
        this.deferPhase(this.phaseElements.indexOf(part.element) + 1)
        return {
          applied: true,
          did: `deferred:  after the other phases, now ${PhaseIds.labelOf(part.element)}, still to do`
        }
      }
      default:
        return this.leftForClaude({ action, when, note }, this.pickWords(part.element.id, mark))
    }
  }

  /**
   * The stage button (`<epic-stage-button>`), Accept Overview or Accept Phases (epic `epic-engine` P29):
   * the page moves on from the stage the mark ended (`stage`) to the next (`PageStages.next()`).
   * - the page in another stage by now (moved by hand, or the mark sent twice):  dropped (`gone`), nothing changed
   * - Accept Phases accepts every build plan waiting too (epic `epic-engine` I125;  Owen, 2026-10-25:  "the mode where
   *   I 'accept the phase' twice (once for symptom/goals, once for plan) is slowing things down.  Collapse them into
   *   one"):  the plans are written with the phases, so ONE press starts the build
   * - logs it (`STAGE accepted overview:  stage phases, write the phases`):  what the session does next
   */
  private applyAccept({ stage }: PlanMark): MarkResult {
    const now = this.stage
    if (!PageStages.isStage(stage) || stage !== now)
      return { applied: false, gone: true, left: `accepts ${stage}, but the page is in ${now}:  dropped` }
    const next = PageStages.next(stage)
    // its own log line below, not `setStage()`'s
    Markup.set(this.page, { stage: next })
    const plans =
      next === "phases" ? [] : this.phaseElements.filter((phase) => phase.getAttribute("plan") === "waiting")
    for (const phase of plans) this.acceptPlan(phase)
    const then =
      next === "phases"
        ? "write the phases and their build plans"
        : `start building${plans.length ? ` (${plans.length} build plan${plans.length === 1 ? "" : "s"} accepted)` : ""}`
    const did = `accepted ${stage}:  stage ${next}, ${then}`
    this.log(`${STAGE_ID.toUpperCase()} ${did}`)
    return { applied: true, did }
  }

  /**
   * A change mark's button (`<epic-change id="ch3">`, epic `epic-engine` P30;  Q13, B), as Owen pressed it:
   * - `accept`:  the change stands.  It's `accepted` now:  the orange goes, the words and the Q&A chip stay for good.
   * - `reopen`:  the question it names opens again (red, Owen's to talk over), and the mark stays orange until
   *   it's answered again and the words rewritten
   *   - no longer handled in a phase (`handled`, P31):  it's back in the lists, to be talked over
   * - the mark gone from the doc (rewritten meanwhile):  dropped (`gone`);  accepted already:  nothing more to do
   * - logs it (`CH3 accepted:  Q13's change stands`)
   */
  private applyChange({ id, action }: PlanMark): MarkResult {
    const change = this.findChange(id)
    const label = String(id).toUpperCase()
    if (!change) return { applied: false, gone: true, left: `${label}:  no such change any more:  dropped` }
    const item = (change.getAttribute("item") ?? "").toUpperCase()
    if (action === "accept") {
      if (change.hasAttribute("accepted")) return { applied: true, did: "accepted already" }
      Markup.set<"epic-change">(change, { accepted: PlanTime.clockTime(this.now) })
      const did = `accepted:  ${item}'s change stands`
      this.log(`${label} ${did}`)
      return { applied: true, did }
    }
    if (action === "reopen") {
      const question = this.findItem(item)
      if (!question) return { applied: false, left: `${label}:  its question ${item} isn't on the page` }
      const was = question.getAttribute("status") ?? "open"
      if (question.hasAttribute("handled")) {
        Markup.set<"epic-item">(question, { handled: undefined })
        this.stamp(question)
      }
      if (was !== "open") {
        // open, red, Owen's to answer again:  `setItem()` would keep an answered question decided.
        // Its answer stays, readable, until he answers again
        Markup.set<"epic-item">(question, { status: "open" })
        this.stamp(question)
        this.markUpdate(question, "reopened")
      }
      const did = `reopened ${item}${was === "open" ? " (open already)" : `, was ${was}`};  the change waits`
      this.log(`${label} ${did}`)
      return { applied: true, did }
    }
    return { applied: false, left: `${label}:  a change takes Accept or Reopen, not ${action}` }
  }

  /**
   * "0. While you were out"'s Done reading (epic `epic-engine` P62):  a Seen on `away`, the section gone (`readAway()`).
   * - gone already (read in another pass):  dropped
   */
  private applyRead({ action }: PlanMark): MarkResult {
    if (action !== "seen")
      return { applied: false, left: "AWAY:  While you were out takes Done reading, not " + action }
    if (!this.page.querySelector(`:scope > epic-section[kind="${AWAY}"]`))
      return { applied: false, gone: true, left: "AWAY:  read already:  dropped" }
    this.readAway()
    return { applied: true, did: "While you were out:  read" }
  }

  /**
   * A line's or a part's Read in "0. While you were out" (epic `epic-engine` I206):  a Seen on `away:<line>`;  that
   * line, or that part (`done`, `fixed`, `asks` ...), leaves the section (`readAwayLine()`).
   * - and what it's about is SEEN too (epic `epic-engine` I268;  Owen, 2026-11-14:  "mark each item Seen"):  every
   *   update block still new in its phase or item (each line of a part, for a part's) stamped `seen`, as its own
   *   Seen does (`seeUpdatesFor()`)
   *   - nothing else about the item changes:  a call or a question still waiting stays red, his to answer
   * - the page server applies it the moment he ticks it (`InstantMarks.applyNow()`):  no Send
   * - the section gone already (read whole):  dropped
   */
  private applyReadLine({ id, action }: PlanMark): MarkResult {
    const line = String(id)
      .toLowerCase()
      .slice(AWAY_ID.length + 1)
    if (action !== "seen")
      return { applied: false, left: `${String(id).toUpperCase()}:  a line takes Read, not ${action}` }
    if (!this.page.querySelector(`:scope > epic-section[kind="${AWAY}"]`))
      return { applied: false, gone: true, left: `${String(id).toUpperCase()}:  read already:  dropped` }
    const seen = this.seeUpdatesFor(line)
    this.readAwayLine(line)
    const updates = seen ? `, ${seen} update${seen === 1 ? "" : "s"} seen` : ""
    return { applied: true, did: `While you were out:  ${line} read${updates}` }
  }

  /**
   * SIDE EFFECT:  every update block still new under away line `line` stamped `seen` (`stampSeen()`);  how many.
   * - `line`:  a phase's or an item's id, or a part's (`done`, `fixed`, `asks` ...):  then each line of that part, as the
   *   section draws it now (`awayLinesOf()`)
   * - new:  not `seen`, and not gone quiet (`PlanDates.isQuiet()`), as `updateUpdates()` counts them
   */
  seeUpdatesFor(line: string): number {
    const ids = (AWAY_PARTS as readonly string[]).includes(line) ? this.awayLinesOf(line as AwayPart) : [line]
    let seen = 0
    for (const id of ids) {
      const host = this.findItem(id) ?? this.document.getElementById(id)
      for (const update of host?.querySelectorAll(UPDATE_BLOCKS) ?? []) {
        if (update.hasAttribute("seen") || PlanDates.isQuiet(update.getAttribute("at"), this.now)) continue
        this.stampSeen(update)
        seen++
      }
    }
    return seen
  }

  /**
   * The lines of part `part` of "0. While you were out", as it's drawn now:  their phase or item ids, in order.
   * - `todo`, the one need part before I277 (an old page's mark):  every need part's lines
   */
  awayLinesOf(part: AwayPart): string[] {
    const section = this.page.querySelector(`:scope > epic-section[kind="${AWAY}"]`)
    const lines: string[] = []
    let current: string | undefined
    for (const line of section?.querySelectorAll("epic-away-line[line]") ?? []) {
      const key = line.getAttribute("line")!
      if (line.hasAttribute("heading")) current = key
      else if (current === part || (part === OLD_TODO && NEED_PARTS.some((it) => it.key === current))) lines.push(key)
    }
    return lines
  }

  /**
   * An update block's Seen (`<epic-update id="up3">`, epic `epic-engine` I168), as Owen pressed it:  stamped
   * `seen` (now), so it's one grey line for everyone, and out of its phase's pen (`updateUpdates()` rewrites `to-see`).
   * - the block gone from the doc:  dropped (`gone`);  seen already:  nothing more to do
   * - logs it (`UP3 seen:  Split in two`)
   */
  private applySeen({ id, action }: PlanMark): MarkResult {
    const label = String(id).toUpperCase()
    const key = String(id).toLowerCase()
    const update = this.document.getElementById(key)
    if (update?.localName !== "epic-update")
      return { applied: false, gone: true, left: `${label}:  no such update any more:  dropped` }
    if (action !== "seen") return { applied: false, left: `${label}:  an update takes Seen, not ${action}` }
    if (update.hasAttribute("seen")) return { applied: true, did: "seen already" }
    return { applied: true, did: this.stampSeen(update) }
  }

  /** SIDE EFFECT:  update block `update` stamped `seen` (now), and logged (`UP3 seen:  Split in two`);  what it did. */
  private stampSeen(update: Element): string {
    Markup.set<"epic-update">(update, { seen: PlanTime.clockTime(this.now) })
    const summary = update.getAttribute("summary")
    const did = `seen${summary ? `:  ${summary}` : ""}`
    this.log(`${update.id.toUpperCase()} ${did}`)
    return did
  }

  ////////////////
  // ## Change marks (epic `epic-engine` P30)
  ////////////////

  /**
   * Is change mark `change` NEW:  stamped less than `PlanDates.QUIET_DAYS` ago (`PlanDates.isQuiet()`), and not `accepted` (a page from before
   * changes needed no approval)?  As the page draws it:  orange while new (`<epic-change>`'s `isQuiet`).
   */
  isNewChange(change: Element): boolean {
    if (change.hasAttribute("accepted")) return false
    return !PlanDates.isQuiet(change.getAttribute("at"), this.now)
  }

  /** Every change mark in the doc, `<epic-change>`, in page order. */
  get changes(): Element[] {
    return Array.from(this.document.querySelectorAll(CHANGE_TAG))
  }

  /**
   * Comment `id` of this epic (`C2`, `c2`), as its review inbox holds it (`readComments`):  what a change mark may name
   * besides an item (epic `epic-engine` T100);  `undefined` for none.
   * - `null`:  the comments aren't known here (no `readComments`:  a page parsed off disk, a test)
   * - read once, then kept
   */
  findComment(id: string): Comment | undefined | null {
    if (!this.readComments) return null
    this.comments ??= this.readComments()
    return this.comments[CommentList.idOf(id)]
  }

  /**
   * Comment `id`'s id as a change mark names it (`c2`), however typed (`C2`);  throws when the epic hasn't got it.
   * - comments not known here (`findComment()`):  taken as typed
   */
  comment(id: string): string {
    if (this.findComment(id) === undefined) throw new PlanDocError(`no comment "${CommentList.label(id)}"`)
    return CommentList.idOf(id)
  }

  /** The comments `readComments` gave, once read (`findComment()`). */
  private comments: Record<string, Comment> | undefined

  /** The change mark with id `id` (`ch3`, any case), or `null`. */
  findChange(id: string): Element | null {
    const key = String(id).toLowerCase()
    if (!CHANGE_ID.test(key)) return null
    const element = this.document.getElementById(key)
    return element?.localName === CHANGE_TAG ? element : null
  }

  /**
   * Bring the change marks up to date, as every edit does (`updateStates()`);  returns how many things changed.
   * - a mark Claude wrote by hand (`<epic-change item="q13">`) is STAMPED:
   *   - `id`:  the next free `ch<N>`, never one used before in the doc (`CHANGE_ID`:  its inbox key)
   *   - `at`:  now
   *   - `answer`:  its question's answer, in short (its `<epic-answer title>`), once it has one:  the chip shows it
   *     months later, whatever the question says by then
   *     - a mark naming a COMMENT (`item="c2"`, epic `epic-engine` T100):  the comment's words, in short, as Owen
   *       wrote them (`findComment()`)
   *   - `was`:  the words it replaced, found in the doc's earlier versions (`earlierVersions`, `ChangeOriginals`;
   *     epic `epic-engine` I160), when first stamped;  none for new words, or when no version tells
   *   - inside a PHASE's text, the item it names is HANDLED IN that phase (`handled`, epic `epic-engine` P31;
   *     Q17, A):  grey, quiet in the lists, its line linking the phase;  logged.  Only when first stamped:  a Reopen
   *     takes it off (`applyChange()`), and the mark rewritten after the next answer puts it back
   *     - a comment's mark changes nothing on its comment (epic `epic-engine` T100):  its thread is answered as
   *       ever, Claude's reply naming the phase
   * - each body host (an Overview sub-section, a phase, an item, the log) lists the marks inside it still waiting
   *   for Accept, in `to-accept` (`ch3 ch5`;  none:  no attribute)
   *   - the SKELETON's, as `part-ids` is:  the page counts and finds them, and the review routes take their marks
   *     (`ReviewInbox.itemIds()`), with the bodies not loaded
   */
  updateChanges(): number {
    let changed = 0
    const changes = this.changes
    let next = Math.max(0, ...changes.map((change) => Number(CHANGE_ID.test(change.id) ? change.id.slice(2) : 0))) + 1
    const now = PlanTime.clockTime(this.now)
    for (const change of changes) {
      const data: Partial<EpicData<"epic-change">> = {}
      if (!CHANGE_ID.test(change.id)) {
        data.id = `ch${next++}`
        const was = change.hasAttribute("was") ? undefined : ChangeOriginals.find(change, this.earlierVersions)
        if (was) data.was = was
        if (this.markHandled(change)) changed++
      }
      if (!change.hasAttribute("at")) data.at = now
      const answer = change.hasAttribute("answer") ? undefined : this.answerOf(change.getAttribute("item") ?? "")
      if (answer) data.answer = answer
      if (!Object.keys(data).length) continue
      Markup.set<"epic-change">(change, data)
      changed++
    }
    const waiting = new Map<Element, string[]>()
    for (const change of this.changes) {
      if (change.hasAttribute("accepted")) continue
      const host = change.parentElement?.closest(CHANGE_HOSTS)
      if (host) waiting.set(host, [...(waiting.get(host) ?? []), change.id])
    }
    for (const host of this.document.querySelectorAll(CHANGE_HOSTS)) {
      const ids = waiting.get(host)?.join(" ")
      if ((host.getAttribute("to-accept") ?? undefined) === ids) continue
      Markup.set<"epic-section">(host, { toAccept: ids })
      changed++
    }
    return changed
  }

  /**
   * Change mark `change`, just stamped:  inside a phase's text, its item is HANDLED IN that phase (`handled`, epic
   * `epic-engine` P31), logged (`Q13 handled in P4`);  changed?
   * - an item already handled there, or a mark outside a phase, or naming no item:  nothing
   */
  private markHandled(change: Element): boolean {
    const phase = change.closest("epic-section[kind='phases'] > epic-phase")
    const item = phase ? this.findItem(change.getAttribute("item") ?? "") : null
    if (!phase || !item || item.localName !== "epic-item" || item.getAttribute("handled") === phase.id) return false
    Markup.set<"epic-item">(item, { handled: phase.id })
    this.stamp(item)
    this.log(`${item.id.toUpperCase()} handled in P${PhaseIds.numberOf(phase)}`)
    return true
  }

  /**
   * Item `id`'s answer in short (its `<epic-answer title>`, at most `ANSWER_MAX` characters);  `undefined` for none.
   * - a comment's id (`c2`):  its words, in short (`findComment()`, epic `epic-engine` T100)
   */
  private answerOf(id: string): string | undefined {
    const words = CommentList.isCommentId(id) ? this.findComment(id)?.text : undefined
    const item = id && words === undefined ? this.findItem(id) : null
    const answer = PlanMarkup.squeeze(words ?? item?.querySelector(":scope > epic-answer")?.getAttribute("title") ?? "")
    if (!answer) return undefined
    return answer.length > ANSWER_MAX ? `${answer.slice(0, ANSWER_MAX - 1).trimEnd()}…` : answer
  }

  /**
   * An item asking TWO choice sets at once (epic `epic-engine` I88, P33:  Owen could pick in only one):  its open
   * sets (`<epic-choices>` not `chosen`), outside its Original Discussion, more than one.  One question, one set.
   * - `epic lint` prints them, failing nothing:  a reply may offer new options while the old wait, and edits go on
   */
  choiceSetProblems(): string[] {
    const problems: string[] = []
    for (const item of this.allItems) {
      const open = Array.from(item.querySelectorAll("epic-choices:not([chosen])")).filter(
        (set) => !set.closest("epic-original")
      )
      if (open.length > 1)
        problems.push(`${item.id.toUpperCase()} asks ${open.length} choice sets at once:  one question, one set`)
    }
    return problems
  }

  /**
   * An item whose details run on:  a paragraph of `DENSE_SENTENCES` or more sentences (epic `epic-engine` T74;  Owen:
   * "too run together.  Break up into paragraphs when context changes").
   * - outside its Original Discussion and its code;  one line per item, naming its densest paragraph
   * - `epic lint` prints them, failing nothing:  a split is a writer's call, and older items are left as they are
   */
  denseParagraphs(): string[] {
    const notes: string[] = []
    for (const item of this.allItems) {
      const counts = Array.from(item.querySelectorAll("p"))
        .filter((paragraph) => !paragraph.closest("epic-original, epic-code, pre"))
        .map((paragraph) => sentenceCount(PlanMarkup.squeeze(paragraph.textContent ?? "")))
      const most = Math.max(0, ...counts)
      if (most >= DENSE_SENTENCES)
        notes.push(
          `${item.id.toUpperCase()} has a paragraph of ${most} sentences:  a new paragraph wherever the context changes`
        )
    }
    return notes
  }

  /**
   * What's wrong with the change marks, as `check()` reports it:
   * - one naming no item on the page (`item`)
   *   - or a comment (`c2`, epic `epic-engine` T100) the epic hasn't got;  taken as it is where the comments aren't
   *     known (`findComment()`)
   *     - NOT a mark stamped while its comment was there (`hadItsComment()`), whose comment is gone since
   *       (epic `epic-engine` I514):  its writer may clear a comment whatever its status (`CommentList.clear()`),
   *       and the mark still says what changed, and why (`answer`)
   * - one not stamped yet (no id):  written by hand, with no `epic` command since (`epic change <name>` stamps it)
   */
  private changeProblems(): string[] {
    const problems: string[] = []
    for (const change of this.changes) {
      const item = change.getAttribute("item")
      const words = PlanMarkup.squeeze(change.textContent ?? "").slice(0, 40)
      if (item && CommentList.isCommentId(item)) {
        if (this.findComment(item) === undefined && !PlanDoc.hadItsComment(change))
          problems.push(`change "${words}" names ${CommentList.label(item)}:  no such comment`)
      } else if (item && !this.findItem(item))
        problems.push(`change "${words}" names ${item.toUpperCase()}:  no such item`)
      if (!CHANGE_ID.test(change.id))
        problems.push(`change "${words}" has no id:  \`epic change <name>\` stamps it (any epic edit does)`)
    }
    return problems
  }

  /**
   * Was change mark `change`, which names a comment, stamped while that comment was there?
   * - it has its id and its `answer`:  the comment's own words, which only the stamp writes, and only from a comment
   *   the epic has (`updateChanges()`, `answerOf()`)
   * - so a mark typed with a wrong id (`c9`) never passes:  no comment, no `answer`
   */
  private static hadItsComment(change: Element): boolean {
    return CHANGE_ID.test(change.id) && !!change.getAttribute("answer")
  }

  /**
   * A new todo, "Follow up:  <title>", red until Owen reviews it (`urgent`):  it asks him to act (I230).
   * - says what's wrong and the fix proposed, read from `source`, the item or part it's from (`FollowUpSummary`)
   * - then links back to it (`from`:  its label, link and what it is), then Owen's note in his words
   * - returns its id, and whether a fix was found:  none, and `inbox apply` tells the agent to write one
   */
  private followUp(
    from: Pick<ReviewPart, "label" | "link" | "what" | "title">,
    source: Element,
    note: string | undefined
  ): FiledFollowUp {
    // Owen's note (Make Todo's box, epic `windows-and-review` P2) goes in as his words
    const said = note ? `<p>${AuthorWords.said(PlanMarkup.text(this.person))}  ${PlanMarkup.text(note)}</p>` : ""
    const link = `<a href="#${from.link}">${PlanMarkup.text(from.label)}</a>`
    const summary = FollowUpSummary.of(source, from.title)
    const made = `<p>From ${link} (${from.what}), marked "Make Todo" on the page:  ${PlanMarkup.text(from.title)}</p>`
    const details = `${summary.html}${made}${said}`
    const id = this.addItem("todo", `Follow up:  ${from.title}`, { details, urgent: true })
    return { id, hasFix: summary.hasFix }
  }

  /**
   * A new todo or question Owen asked for from the page (`{ action: "new", kind, title, note?, near? }`, epic
   * `airplane` P2), made as `plan-doc add` makes one (`addItem()`):  his note its details, a line linking what it's
   * about (`near`), and a Noted status card saying where it came from;  one log line.
   * - a mark with no kind or title (a hand edit):  dropped (`gone`), nothing made
   */
  private addFromPage({ id: key, kind, title, note, near, at }: PlanMark): MarkResult {
    if (!kind || !title) return { applied: false, gone: true, left: "a new item with no kind or title:  dropped" }
    // a new PHASE (Add phase, epic `epic-engine` P34):  Claude drafts it, as `/epic phase` does, with Owen's words
    if (kind === "phase")
      return {
        applied: false,
        left: `${String(key).toUpperCase()}:  a new phase from the page, "${title}"${note ? `:  ${note}` : ""}:  draft it (add-phase), then inbox clear`
      }
    const about = near ? `<p>About ${this.aboutLink(near)}.</p>` : ""
    const details = `${promptHTML(note)}${about}`
    // their words, as one filed from them (epic `epic-engine` T88, I435)
    const requested = kind === "todo" || kind === "issue"
    const id = this.addItem(kind, title, { details: details || undefined, requested })
    const written = at ? `, written ${PlanTime.clockTime(new Date(at))}` : ""
    this.noteStatus(id, `${MADE_FROM_PAGE}  ${AuthorWords.newItem(PlanMarkup.text(this.person), kind)}${written}.`)
    this.log(
      `${id.toUpperCase()} made from the page:  ${AuthorWords.newItem(this.person, kind)} (${String(key).toUpperCase()})`
    )
    return { applied: true, did: `made ${kind} ${id.toUpperCase()}:  ${title}` }
  }

  /** A link to `id` (an item, a phase, an Overview sub-section, `summary`) as HTML;  its id alone when it's gone. */
  private aboutLink(id: string): string {
    const part = this.reviewPart(id)
    const item = part ? null : this.findItem(id)
    if (!part && !item) return PlanMarkup.text(id.toUpperCase())
    const link = part?.link ?? item!.id
    return `<a href="#${link}">${PlanMarkup.text(part?.label ?? item!.id.toUpperCase())}</a>`
  }

  /**
   * The More Details card a request's note asks for:  for Add Details or revisit now, `host`'s `<epic-more>` when
   * no reply follows it (Claude's answer to the request, just written);  else `undefined`.
   */
  private static moreAnswering(host: Element, action: string, when: string | undefined): Element | undefined {
    if (action !== "details" && !(action === "revisit" && when === "now")) return undefined
    const more = host.querySelector(`:scope > ${MORE_TAG}`)
    if (!more) return undefined
    for (let next = more.nextElementSibling; next; next = next.nextElementSibling)
      if (next.localName === "epic-reply" && !next.hasAttribute("slot")) return undefined
    return more
  }

  /**
   * What's left for Claude:  revisits (with or without a pick), Add Details, and actions there are none of.
   * - `picked`:  the mark's picks in words (`pickWords()`), `""` for none
   */
  private leftForClaude({ action, when, note }: Omit<PlanMark, "id">, picked: string): MarkResult & { applied: false } {
    switch (action) {
      case "revisit": {
        if (when === "now") return { applied: false, left: "revisit now:  an agent's (`inbox done` once answered)" }
        if (!picked) return { applied: false, left: `to talk over${note ? `:  "${note}"` : ""}` }
        // "pick B, but ...":  never applied, the remark may change the pick
        return { applied: false, left: `to talk over:  ${PlanItem.pickAsks(picked, note)}` }
      }
      case "details":
        return { applied: false, left: "Add Details:  an agent's (`inbox done` once written)" }
      default:
        return { applied: false, left: `no such action:  ${action}` }
    }
  }

  /** Owen's note on an Overview sub-section, as a paragraph at its end;  once. */
  private keepNoteInPart(part: Element, { note, stamp, how }: { note: string; stamp: string; how: string }): void {
    const lead = AuthorWords.noteLead(PlanMarkup.text(this.person), PlanMarkup.text(stamp), PlanMarkup.text(how))
    const line = `<p>${lead}  ${PlanMarkup.text(note)}</p>`
    const same = Array.from(part.querySelectorAll(":scope > p")).some(
      (p) => PlanMarkup.squeeze(p.outerHTML) === PlanMarkup.squeeze(line)
    )
    if (!same) Markup.append(part, line)
  }
}

/** `node`'s text nodes, at any depth, in document order. */
function textNodes(node: Node): Node[] {
  return Array.from(node.childNodes).flatMap((child) => (child.nodeType === 3 ? [child] : textNodes(child)))
}

/** `PlanItem.asProse()`'s option for text as a reader sees it:  every element's heading, at any depth. */
const PLAIN = { plain: true }

/** What Owen's note on a test answer is kept as (`<epic-reply re>`):  its result in words. */
const TEST_NOTE_AS: Record<string, string> = {
  passed: "test passed",
  failed: "test failed",
  skip: "test skipped",
  notnow: "test not now"
}

/** What a rewrite of an item's details (`PlanDoc.setDetails()`) leaves where it is, slotted children aside. */
const KEPT_ON_REWRITE = ["epic-answer", "epic-original", "epic-commit"]

/** The slot of Claude's status cards on an item or an Overview sub-section (`<epic-status slot="status">`). */
const STATUS_SLOT = "status"

/** The slot of a status card's summary, under its reading (`<p slot="summary">`). */
const SUMMARY_SLOT = "summary"

/** The slot of Owen's kept notes on the summary (`<epic-reply slot="notes">`, `PlanDoc.keepNote()`). */
const NOTES_SLOT = "notes"

/** A phase by its number:  `p3`, `3`. */
const OLD_PHASE_REF = /^p?\d+$/

/** The quote `add --start` gives an item, `Owen:  “<their words>”` (`startedBody()`):  the words. */
const STARTED_QUOTE = /^[^:“]+:\s+“([\s\S]*)”\s*$/

/**
 * What takes review notes as an item does, but isn't one (`PlanDoc.reviewPart()`):
 * its inbox `id`, `element`, `kind` (`overview`, `phase`, `summary`), and how a todo or a note names it:
 * `label`, `link` (an `#id`), `what` it is in words, `title`.
 */
type ReviewPart = {
  id: string
  element: Element
  kind: "overview" | "phase" | "summary"
  label: string
  link: string
  what: string
  title: string
}

/** Tags that stand as blocks in a status card's reading or summary;  anything else is inline, wrapped in a `<p>`. */
const STATUS_BLOCKS = /^(p|ul|ol|dl|div|blockquote|pre|table)$/

/** How many sentences make an item's paragraph run on (`PlanDoc.denseParagraphs()`). */
const DENSE_SENTENCES = 5

/**
 * A sentence's end, followed by the next's start (a capital, a digit, a quote or a bracket);  as `epic pages fuss`.
 * - NOT a list's number written inline (`1. Example, 2. Markup`):  a period right after a word of 1-3 digits
 *   (epic `epic-engine` I283:  M12's list counted as five sentences)
 */
const SENTENCE_END = /(?<!(?:^|[\s(])\d{1,3})[.?!]["'”)\]]*\s+(?=[A-Z0-9"“'(])/g

/** How many sentences `text` holds, as `SENTENCE_END` splits them. */
function sentenceCount(text: string): number {
  return text ? (text.match(SENTENCE_END)?.length ?? 0) + 1 : 0
}

/** What `PlanDoc.followUp()` made:  the new todo's id, and did its source propose a fix? */
type FiledFollowUp = { id: string; hasFix: boolean }

/** A mark's outcome for a new follow-up, as `inbox apply` prints it:  with no fix found, the agent's to write one. */
function filedDid({ id, hasFix }: FiledFollowUp): string {
  const made = `to todo ${id.toUpperCase()}`
  return hasFix ? made : `${made}:  no fix proposed yet, write one in its "${FIX_LABEL}" field`
}

/** The review marks that settle an item (his ✓, his x), as against sending it back (`isSentBackSelfFix()`). */
const SETTLING_MARKS: ReadonlySet<string> = new Set(["approve", "drop", "skip"])

/** A Done status card, among an item's children. */
const DONE_CARD = ':scope > epic-status[state="done"]'

/** A status card that's finished:  done or noted. */
const FINISHED_CARD = ':scope > epic-status:not([state="underway"])'

/**
 * Is Claude on `item` by a status card?  Not by one left underway from before the item was canceled (epic
 * `epic-engine` I435:  I312 read UNDERWAY and was struck through at once).
 */
function isUnderway(item: Element): boolean {
  const card = Array.from(item.querySelectorAll(UNDERWAY_CARD)).at(-1)
  if (!card) return false
  if (item.getAttribute("status") !== CANCELED) return true
  const began = Date.parse((card.getAttribute("at") ?? "").replace(" ", "T"))
  const canceled = Date.parse(item.getAttribute("changed") ?? "")
  // a card's time is to the minute
  return !(canceled >= began + 60_000)
}

/** How long Owen's ask keeps an item from closing as obsolete (`recentAsk()`). */
const RECENT_ASK_DAYS = 14

/** A Noted card's line for a todo `inbox apply` made (Q19):  `Made todo T23 to follow this up.`, linked. */
function filedTodo(todo: string): string {
  return `Made todo <a href="#${todo}">${todo.toUpperCase()}</a> to follow this up.`
}

/** A phase's `plan` values its Accept plan takes:  `waiting`, and `held` (paused by Owen, epic `epic-engine` I221). */
const PLAN_ASKED: ReadonlySet<string> = new Set(["waiting", "held"])

/**
 * The pick mark an Approve or a phase's Do this (`todo`) carries (epic `epic-engine` I217), else `undefined`.
 */
function carriedPick(mark: PlanMark): PlanMark | undefined {
  if (mark.action !== "approve" && mark.action !== "todo") return undefined
  const fields = ReviewInbox.pickOf(mark)
  return Object.keys(fields).length ? { id: mark.id, action: "pick", at: mark.at, ...fields } : undefined
}

/** `mark` without its option set changes (`PickFields`, every set's):  what's left of it to apply by itself. */
function withoutSetChange(mark: PlanMark): PlanMark {
  const { pick: _p, choices: _c, multiple: _m, added: _a, edited: _e, removed: _r, sets: _s, ...rest } = mark
  return rest
}

/**
 * An approve's result, saying the comments it carries (epic `epic-engine` I163):
 * `plan accepted:  build it, with comments to fold in:  C4, C5`.
 * - any other mark, or none carried:  `result` as it is
 */
/**
 * `result`, saying the item was reopened first (`reopened`, epic `epic-engine` I359):  `reopened;  <did>`, or the
 * left mark's `reopened` set, so `inbox apply` writes the doc for it and says so.
 */
function withReopened(result: MarkResult, reopened: boolean): MarkResult {
  if (!reopened) return result
  return result.applied ? { ...result, did: `reopened;  ${result.did}` } : { ...result, reopened: true }
}

function withCommentsToFold(result: MarkResult, mark: PlanMark): MarkResult {
  if (!result.applied || mark.action !== "approve" || !mark.comments?.length) return result
  const ids = mark.comments.map(CommentList.label).join(", ")
  return { ...result, did: `${result.did}, with comments to fold in:  ${ids}` }
}

/**
 * A Noted card's line for Owen's pick:  `Chose B · Bananas:  <what>`.
 * - e.g. `Chose B · Bananas:  recorded as the answer;  waiting for the next phase, P9 · Build`
 */
function pickedWords(option: OptionCard, what: string): string {
  return PlanMarkup.text(`Chose ${option.letter} · ${option.title}:  ${what}`)
}

/** The cards a pick's option set may sit in, for its log line (`PlanDoc.pickOption()`). */
const REPLY_TAG = "epic-reply"
const MORE_TAG = "epic-more"

/** A pick's card set by position, for a message:  ` in card set 2`;  `""` for the item's own (none given). */
function cardSetWords(choices: number | undefined): string {
  return choices === undefined ? "" : ` in card set ${choices + 1}`
}

/** The update BLOCKS (`updateUpdates()`):  dated or titled;  a bare UPDATE label is none. */
const UPDATE_BLOCKS = "epic-update[at], epic-update[summary]"
/** The parts of "0. While you were out", by their headings' keys:  a Read on one reads each of its lines. */
const AWAY_PARTS: readonly AwayPart[] = ["done", "underway", "fixed", "issues", "tests", "asks", OLD_TODO]

/**
 * What needs Owen, a part each, in the section's order (epic `epic-engine` I277):  its key (its heading's line), its
 * colour, its heading.
 */
const NEED_PARTS: readonly { key: NeedPart; state: AwayState; title: string }[] = [
  // first of all, above What was done (Owen, 2026-11-14)
  { key: "asks", state: "attention", title: "Waiting on you" },
  { key: "fixed", state: "replied", title: "Fixed, to review" },
  { key: "issues", state: "open", title: "Newly opened issues" },
  { key: "tests", state: "open", title: "New manual tests" }
]

/** The tags whose `phase` names a phase by number:  renumbered with it (`PlanDoc.makeRoomForPhase()`). */

/** A prompt's text as `<p>`s:  blank lines split paragraphs, single newlines become `<br>`;  `""` for none. */
function promptHTML(prompt: string | null | undefined): string {
  return withPictures(promptBlocks(prompt ?? ""), prompt ?? "")
}

/**
 * A typed prompt as HTML:  its fenced code blocks (```` ```ts ```` ... ```` ``` ````) as code, the rest as paragraphs
 * (`PlanMarkup.paragraphs()`;  epic `epic-engine` P77:  the demo's pasted code read as one paragraph, its fences and all).
 * - a code block:  `<pre><code class="language-ts">`, escaped, its lines as typed;  colored and given a Copy button by the
 *   docs runtime, as every `<pre><code>` on a page
 * - a fence never closed:  the rest is code
 */
function promptBlocks(prompt: string): string {
  const html: string[] = []
  let rest = prompt
  for (;;) {
    const open = /^\s*```([\w+-]*)[^\n]*\n/m.exec(rest)
    if (!open) break
    html.push(PlanMarkup.paragraphs(rest.slice(0, open.index)))
    const body = rest.slice(open.index + open[0].length)
    const close = /^\s*```\s*$/m.exec(body)
    const code = (close ? body.slice(0, close.index) : body).replace(/\n$/, "")
    const language = open[1] ? ` class="language-${PlanMarkup.attribute(open[1])}"` : ""
    html.push(`<pre><code${language}>${PlanMarkup.escapeAll(code)}</code></pre>`)
    rest = close ? body.slice(close.index + close[0].length) : ""
  }
  html.push(PlanMarkup.paragraphs(rest))
  return html.join("")
}

/**
 * `html`, made from the person's typed `words`, with each picture's words in it (`![IMG2](pictures/kickoff-...png)`,
 * epic `epic-engine` P75) a labelled `<epic-picture>`, its label as `words` name it.
 */
function withPictures(html: string, words: string): string {
  const pictures = Pictures.picturesOf(words)
  let index = 0
  return html.replace(PROMPT_PICTURE, (_, path: string) => {
    const label = pictures[index++]?.label ?? ""
    const named = PlanMarkup.attribute(label)
    return `<epic-picture label="${named}"><img src="${PlanMarkup.attribute(path)}" alt="${named}"></epic-picture>`
  })
}

/** A picture's words in a prompt, as `PlanMarkup.paragraphs()` leaves them:  its path captured. */
const PROMPT_PICTURE = /!\[(?:IMG\d+|picture)\]\(([^)\s<]+)\)/g

/** The doc pass's phase, by its name:  `Doc Review` (epic `epic-engine` P33:  it floats to the end). */
const DOC_REVIEW = /^doc review$/i

/** A change mark's tag (epic `epic-engine` P30). */
const CHANGE_TAG = "epic-change"

/** An item mark's tag, a To review field's chips (`updateToReview()`, epic `epic-engine` P45). */
const MARK = "epic-mark"

/**
 * The hosts whose `to-accept` lists the change marks waiting inside them:  the body hosts of a split doc
 * (`EpicParts`), the nearest one holding each mark.
 */
const CHANGE_HOSTS = [
  "epic-overview > epic-section[kind='overview-part']",
  "epic-section[kind='phases'] > epic-phase",
  "epic-section > epic-item",
  "epic-page > epic-section[kind='log']"
].join(", ")

/** The longest answer a change mark's chip keeps (`answer`):  a line or two. */
const ANSWER_MAX = 160

/** A change mark as `epic inbox` lists it:  its first words, then its question (`"todos fold into ..." (Q16)`). */
function changeTitle(change: Element): string {
  const words = PlanMarkup.squeeze(change.textContent ?? "")
  const short = words.length > 50 ? `${words.slice(0, 49).trimEnd()}…` : words
  return `"${short}" (${(change.getAttribute("item") ?? "?").toUpperCase()})`
}

/** "While you were out"'s title, its own:  numbered 0, before the Overview's 1 (epic `epic-engine` P62). */
const AWAY_TITLE = "0. While you were out"

/** A line of "0. While you were out":  which of its title's badges it counts in, and so its tick's colour. */
type AwayState = "recent" | "progress" | "replied" | "open" | "attention"

/** The away lines' colours, most pressing first. */
const AWAY_STATE_ORDER: readonly AwayState[] = ["attention", "replied", "open", "progress", "recent"]

/**
 * What's new in "0. While you were out", for its title's badges:  `recent:2 progress:1 attention:3`.
 * - its lines as drawn, each in its own colour (epic `epic-engine` I435):  the counts and the lines agree
 */
function awayCounts(section: Element): string {
  const counts = new Map<string, number>()
  for (const line of Array.from(section.querySelectorAll("epic-away-line[state]:not([heading])"))) {
    const state = line.getAttribute("state")!
    counts.set(state, (counts.get(state) ?? 0) + 1)
  }
  return AWAY_STATE_ORDER.flatMap((state) => (counts.get(state) ? [`${state}:${counts.get(state)}`] : []))
    .reverse()
    .join(" ")
}

/**
 * The colour item `item`'s away line takes:  its row's (`state`), as the counts' rule groups it
 * (`StateFilter.colorOf()`:  light orange with orange, light yellow with yellow, the blues together).
 */
function awayStateOf(item: Element): AwayState | undefined {
  const color = StateFilter.colorOf(item.getAttribute("state") ?? "")
  return (AWAY_STATE_ORDER as readonly string[]).includes(color) ? (color as AwayState) : undefined
}
