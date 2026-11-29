import { For, Show, createMemo } from "solid-js"
import { isServer, type JSX } from "@solidjs/web"

// Import directly:  the persist barrel would bring the database and server places too
import { PrefStore } from "spell/util/persist/PrefStore"
import { E, UI } from "spell/ui/core"

import { PageStages, PhaseStatuses } from "spell/epic/phases"
import { PageNotices, SUMMARY_ID, type NewItem, type NewKind, type TestsEntry } from "spell/epic/review"
// its view of the review inbox:  the file, not `epic-review`'s barrel (`index.ts` defines that family)
import { ReviewState } from "spell/epic/components/epic-review/ReviewState"
import type { ReviewShows } from "spell/epic/components/epic-review/EpicReview.types"
import { NEW_KIND_LOOKS } from "spell/epic/components/epic-new-item/EpicNewItem.types"
import { FOCUS_ASKED, type FocusAsk } from "spell/epic/components/epic-focus/EpicFocus.types"
import { DrawnState, NEEDS_PERSON, STATUS_SLOT } from "spell/epic/components/epic-item/EpicItem.types"
import type { ItemState } from "spell/epic/components/epic-item/EpicItem.types"
import { ScrollAnchor } from "spell/epic/components/epic-item/ScrollAnchor"
import {
  SHOW_ALL,
  STATE_PICK,
  type StatePickDetail
} from "spell/epic/components/epic-state-filter/EpicStateFilter.types"

import { epicSectionVocabulary } from "./EpicSection.en"
import { DOMEpicFoldElement, EpicFold } from "./EpicFold"
import { ItemFold } from "./ItemFold"
import { PhaseDrag } from "./PhaseDrag"
import { phaseFields } from "./PhaseFields"
import { PhaseState } from "./PhaseState"
import { MARKED_SHOWS_AS, StateFilter, type ChipPick } from "./StateFilter"
import { CloseAllRule, type CloseAllKind, type CloseWord } from "./CloseAllRule"
import { TestQueue } from "./TestQueue"
import {
  CLOSED_STATUSES,
  COUNT_ATTRIBUTES,
  COUNT_CHANGED,
  COUNTED,
  EMPTY,
  EMPTY_LINES,
  FILTER,
  FILTER_KEY,
  FILTER_STATES,
  ORANGE_STATES,
  ITEM_KINDS,
  NEW_HERE,
  NUMBERED_BLOCKS,
  PHASE_FIELDS,
  PHASE_FILTER_STATES,
  REPORT,
  AWAY,
  FOLD_KEY,
  SECTION_LOOKS,
  STAYS_FOLDED_KINDS,
  ALL_QUERY,
  TEST_ALL,
  TEST_QUERY,
  type ChipState,
  type ChipStateName,
  type ContentsEntry,
  type EpicSectionVocabulary,
  type FilterState,
  type ItemStateName,
  type PhaseFieldName,
  type PhaseStateName,
  type SectionCount,
  type SectionLook,
  type StateFilterEntry
} from "./EpicSection.types"

import foldCSS from "./EpicFold.css?inline"
import sectionCSS from "./EpicSection.css?inline"
import runsPageCSS from "./EpicSection.runs.css?inline"
import chipsCSS from "./StateChips.css?inline"

/****************
 * ### `DOMEpicSectionElement`
 * The DOM element of `<epic-section>`:  a fold's (`DOMEpicFoldElement`), plus its state filter,
 * which the epic page's toolbar reads and sets to filter every section at once (`spell-doc-runtime.js`).
 * - Above `EpicSection`:  its `elementSetup` reads it while the class is defined.
 ****************/
export class DOMEpicSectionElement extends DOMEpicFoldElement {
  /**
   * Its state filter:  each state its items are in, how many, and whether they show;  none without items.
   * Read untracked (`EpicSection.stateFilter()`):  the page follows its `epic-filter-changed` instead.
   */
  get stateFilter(): readonly StateFilterEntry[] | undefined {
    return this.section?.stateFilter()
  }

  /**
   * Its chips, the Phases section's too:  each state it draws a chip for, and whether it shows;  none, `[]`.
   * - what the page's toolbar SETS by colour, and reads back to draw each of its chips on, off or mixed
   *   (epic `epic-engine` I259)
   * - read untracked, as `stateFilter`
   */
  get chipStates(): readonly { state: string; on: boolean }[] {
    return this.section?.chipStates() ?? []
  }

  /**
   * How many of its items Owen marked in this pass (epic `epic-engine` P43), and the Phases section's phases with
   * Claude (I147):  the page's toolbar adds them up.
   * - the phases drawn blue (`progress`, I170) too:  its own filter counts them in its blue badge, and the toolbar's
   *   chips are the items' alone (`stateFilter()`)
   * - read TRACKED:  the toolbar follows each mark (and reads `stateFilter` again with it)
   */
  get markedCount(): number {
    const section = this.section
    if (!section) return 0
    const working = section.kind === "phases" ? (section.stateCounts().get("progress") ?? 0) : 0
    return section.marked().size + working
  }

  /**
   * Its state chips' counts as one string (`progress:1 attention:3`), read TRACKED:  the page's toolbar follows it,
   * so an item being worked on moves from red to blue there as on its own chips (Owen, 2026-10-26).
   */
  get chipCounts(): string {
    return [...(this.section?.stateCounts() ?? [])].map(([state, count]) => `${state}:${count}`).join(" ")
  }

  /** Show its items in `states` only (none:  every state), as if picked on its own chips;  remembered. */
  showStates(states: readonly string[] | undefined): void {
    this.section?.showStates(states)
  }

  /**
   * A link is landing on `target`, in this page:  show it, whatever the page's stage or a state filter hides
   * (`EpicSection.showLinked()`).  Returns whether that showed something hidden.
   */
  showLinked(target: Element): boolean {
    return this.section?.showLinked(target) ?? false
  }

  /** Its component, as a section. */
  private get section(): EpicSection | undefined {
    return this.component as EpicSection | undefined
  }
}

/****************
 * ### `EpicSection`
 * The component behind `<epic-section>`:  one section of an epic page, by `kind`:
 * Phases, Questions ... Log, or one of the Overview's sub-sections.
 * - A fold (`EpicFold`):  its numbered title, the kind's icon (fixed per kind, from the vocabulary),
 *   then its children:  phases, items, log events or prose.
 *   - the title:  `3. Questions`, by its place among the page's blocks;
 *     `1.2 Why` for an Overview sub-section, its title its own
 * - Its COUNT (P10):  `open/all` of its items (or phases), open being any status but `done`, `decided` or
 *   `canceled`;  none without any.
 *   - on no title badge:  the state chips say the numbers (Owen, 2026-10-10:  "We can remove the (37/58) pill ...
 *     since we have the numbers in the filters");  the Phases section's `4/53` went with its chips (epic
 *     `epic-engine` I157)
 *   - the page's toolbar reads it (`contentsEntry`)
 *   Counted again whenever a child comes, goes, or changes its `status` or `state`
 *   (`@watches`:  the live update, a part loading).
 * - An item section's STATE FILTER (P10;  chips with counts, epic `airplane` P8), at the title's end:
 *   - one chip per state its items are in, in the state's colour, with how many:
 *     solid while that state's items show, outlined while hidden
 *   - a click (epic `epic-engine` I242;  `StateFilter.nextShown()`):  toggles that chip and every state of its colour;
 *     the last one off, the next colour shows instead
 *   - an ⌥-click (epic `epic-engine` I166):  only that colour, whatever showed
 *   - a filtered list says `3 hidden · show all` under it
 *   - a link landing on an item it hides shows that item anyway, until the reader picks a chip again
 *     (`showLinked()`, epic `epic-engine` I191);  so does a section hidden for being empty
 *   - each item it hides is marked `data-epic-filtered` (page state, never in the file:  the live patch keeps it),
 *     which the page sheet hides (`EpicSection.runs.css`;  a `::slotted(#id)` rule per item before epic `epic-engine`
 *     P45)
 *   - remembered per page (`FILTER_KEY`):  the states the reader turned OFF, never the ones showing
 *     (epic `epic-engine` I265;  Owen, 2026-11-13:  checked-off issues vanished, as blue had no items when he last
 *     clicked a chip):  a state with no items then shows as soon as some appear;  `epic-filter-changed` says it changed
 *   - the page's toolbar filters every section at once, through its DOM element (`DOMEpicSectionElement`)
 * - The Phases section's STATE FILTER (epic `epic-engine` I157;  Owen, 2026-10-29:  "badges for
 *   'undone|updated|complete' -- e.g. 49 phases in this plan are a lot to scroll past"):  the same chips, rule, note,
 *   marks and memory, before its gear, by a phase's state (`PhaseState.of()`)
 *   - its phases with Claude in the blue badge, as an item section's marked items
 *   - NOT in the page's toolbar chips, which are the items' (`stateFilter()`)
 * - An item section's lines are drawn as rounded cards, one per RUN of lines between unfolded items' details
 *   (Owen, 2026-10-24):  each run's first line rounded on top, its last on the bottom.
 *   - by position, with sibling selectors, in a page sheet it registers (`EpicSection.runs.css`, P45;  Owen,
 *     2026-10-25:  "generic CSS, using sibling selectors ... rather than with explicit ids"):  the phases and the
 *     Overview's parts too
 * - The Phases section's title ends in a GEAR (epic `epic-engine` I166;  `EpicFold.renderGear()`), its menu
 *   "Show each phase's files" and "Show each phase's checks", ticked while on (the Files / Verify toggles before;
 *   Owen, 2026-10-29:  "something I'd rarely choose")
 *   - each shows or hides that field in every phase (`PhaseFields.setEveryPhase()`, forgetting each phase's own
 *     choice of it), through `--epic-files-display` / `--epic-verify-display`, which the fields read
 *   - a phase's own gear chooses for it alone (`<epic-phase>`)
 *   - remembered per page, under the toggles' old key
 * - While the page agrees its phases (`<epic-page stage="phases">`, reviewed), "Accept Phases" before the gear
 *   (`<epic-stage-button>`, `EpicFold.renderStageButton()`;  epic `epic-engine` I180):  the header's green pill in
 *   Send's place before (P29)
 * - No Plan changes box above the phases any more (Owen, 2026-10-11):  each phase draws its own (`<epic-phase>`).
 *   An older doc's copies (`<epic-updated slot="changes">`, T14) have no slot to show in;  the tool removes them.
 * - EMPTY (epic `epic-engine` P70;  Owen, 2026-11-09:  "We should just go ahead and hide them in all modes if they are
 *   empty"), it hides, at every stage (`PageStages.hides()`, `:state(hidden)`), unless you could add to it right now:
 *   its kind has a New button and the page is being reviewed.  Those keep their title, a short line on it that says
 *   what's missing ("Nothing to do", `EMPTY_LINES`) and the New button (`emptyLine()`).
 * - A REPORT (`kind="report"`, P14):  prose a run wrote for Owen to read (an overnight `/bedtime` report).
 *   - right after the Overview, on the page's section band
 *   - titled its own (`title`), never numbered, so the sections after it keep theirs
 * - An Overview sub-section is reviewed as an item is, only while the page is reviewed
 *   (decision Q14;  `<epic-review buttons="part">`):
 *   - Make Todo, Revisit in `tools` (no Approve:  Q14 asks for notes, not sign-off)
 *   - its note box at the end of its body, a marked note at its top
 *   - Claude's status cards (`slot="status"`, P13) just above the note box
 *   - Revisit and Edit unfold it (`epic-note-showing`)
 * - NEW ITEMS (epic `airplane` P2), while the page is reviewed:
 *   the Todos and Questions sections end with
 *   - the new items of their kind Owen asked for and Claude hasn't made yet (Edit, Remove:  `newItemList()`)
 *   - then a New todo / New question button, which opens the form there (`<epic-new-item>`)
 * - The Manual tests section's tests are answered WHERE THEY ARE (epic `epic-engine` P51, Q53;  the separate test run
 *   went):  Approve passes one, a note (and a screenshot pasted in it) says what Owen saw, the note box's x says it
 *   no longer applies;  left alone, it waits.  Its button, on its title while reviewed and a test is open
 *   (`testButton()`):
 *   - "Start testing · 9":  Claude prepares the tests first, a request for now (`ReviewClient.prepareTests()`):  it
 *     checks what it can itself, writes out the rest step by step with a screenshot, and stamps each `prepared`
 *   - "Preparing tests", turning, while it does (a click calls it off);  once done, FOCUS MODE opens on its Tests tab,
 *     in that order, on the first test he hasn't answered (epic `epic-engine` P57, decision Q65 A:  `epic-focus-asked`,
 *     which `<epic-page>` hears)
 *   - every open test prepared:  "Focus on the tests · 3 left", which opens Focus mode there again;  Focus mode's
 *     Back and Next step through them (the section's own "Next test", landing on each in the page, went with Q65)
 *   - the address's `?test=1` presses it as the page loads (`epic test <epic>`);  with `all`, its last line links the
 *     next epic with open tests once every test here is answered
 * - SIDE EFFECT:  observes its own children, from the first count on (`@watches`);
 *   follows the review inbox while connected (an Overview sub-section, Todos, Questions).
 ****************/
export class EpicSection extends EpicFold<EpicSectionVocabulary> {
  @E.proto static vocabulary = epicSectionVocabulary
  @E.protoMerged static elementSetup = {
    DOMElement: DOMEpicSectionElement,
    styleSheets: {
      "epic-fold": foldCSS,
      "epic-state-chips": chipsCSS,
      "epic-section": sectionCSS
    }
  } satisfies Partial<E.ElementSetup>

  ////////////////
  // ## State
  ////////////////

  /**
   * The states the reader turned OFF, as last left on this page;  `undefined`:  none, so every state shows.
   * - Every other state shows, one that had no items when the reader clicked too (epic `epic-engine` I265).
   * - A state turned off stays off while it has no items, and when more come.
   * - by the DOM element's own `id`, read plainly:  a starting value, never followed
   */
  @E.state accessor turnedOff: readonly string[] | undefined = EpicSection.savedFilters()[this.domElement.id]

  /**
   * Its view of the review inbox:
   * - an Overview sub-section's:  keyed by its id (is the page reviewed?  has it a marked note?)
   * - the Manual tests section's:  keyed by its id, `tests`, for Start testing's request (epic `epic-engine` P51)
   * - the Todos and Questions sections':  for their new items (no id:  never marked themselves)
   * - other kinds never read it
   */
  readonly reviewState = new ReviewState(() =>
    this.kind === "overview-part" || this.kind === "tests" ? this.id : undefined
  )

  /** The Todos or Questions section's `<epic-new-item>`, as drawn:  Edit on a waiting item opens its form on it. */
  private newItem: (HTMLElement & { open: boolean; editing?: string }) | undefined

  /**
   * The waiting item its form is open on (Edit on its card):  its card hides until the form closes, so it shows once
   * (epic `epic-engine` I185;  Owen, 2026-10-30:  "clicked the pencil to edit it -- showing up twice")
   */
  @E.state accessor editingNew: string | undefined = undefined

  ////////////////
  // ## Derived state
  ////////////////

  /** The kind's look:  icon and title key;  `undefined` for an Overview sub-section or a report (titled their own). */
  readonly look = createMemo((): SectionLook | undefined => {
    const kind = this.kind
    return kind && kind in SECTION_LOOKS ? SECTION_LOOKS[kind as keyof typeof SECTION_LOOKS] : undefined
  })

  /** Its icon (after `look`, which it reads:  memos compute as they're made). */
  readonly glyph = new E.IconGlyph({ owner: this, name: () => this.look()?.icon })

  /**
   * Its number, by its place:  `3` for the third block of the page;  `1.2` for the Overview's second part;
   * "" for a report, which isn't numbered.
   */
  readonly number = createMemo(() => {
    void this.layout
    return this.isConnected ? this.place(this.kind) : ""
  })

  /** A section of a kind with an empty line (`EMPTY_LINES`), with nothing in it and no part on its way. */
  readonly empty = createMemo(() => {
    void this.slots.filledSlots
    return !isServer && (this.kind ?? "") in EMPTY_LINES && PageStages.isEmpty(this.domElement)
  })

  /**
   * Its counted children (items, or phases), read again whenever a child comes, goes or changes its status or state:
   * the count and filter follow.
   * - A NEW list on every change, so the count reads the children's `status` again.
   */
  @E.watches({ childList: true, subtree: true, attributeFilter: COUNT_ATTRIBUTES })
  get counted(): readonly Element[] {
    void this.slots.filledSlots
    if (!this.counts() || isServer) return NOTHING_COUNTED
    return Array.from(this.domElement.querySelectorAll(COUNTED))
  }

  /**
   * It stays FOLDED (the Log, `STAYS_FOLDED_KINDS`):  the page's expand-all leaves it folded (`expandAllUnder()`),
   * and every load starts it folded (the docs runtime's `STAYS_FOLDED`).
   * - a link into it, a click on its title and ⌥-click on its own chevron still open it
   */
  get staysFolded(): boolean {
    return STAYS_FOLDED_KINDS.includes(this.kind ?? "")
  }

  /** Its count:  `{ open, total }`;  `undefined` for a kind that isn't counted, or with nothing to count. */
  readonly count = createMemo((): SectionCount | undefined => this.countOf(this.counted))

  /**
   * Each item's state, in page order;  the Phases section's phases' (`PhaseState.of()`:  red, orange, blue, dotted
   * blue, green, grey, the first that holds;  epic `epic-engine` I157, I170), which its chips filter as an item
   * section's do.
   */
  readonly itemStates = createMemo((): { item: Element; state: ChipStateName }[] => {
    if (this.kind === "phases")
      return this.counted
        .filter((child) => child.localName === "epic-phase")
        .map((phase) => ({ item: phase, state: this.phaseStateOf(phase) }))
    return this.holdsItems()
      ? this.counted
          .filter((child) => child.localName === "epic-item")
          .map((item) => ({ item, state: this.drawnStateOf(item) }))
      : []
  })

  /**
   * Its items Owen has MARKED in this pass, not applied yet (epic `epic-engine` P43;  `ReviewState.isMarked()`).
   * - counted apart, in the blue badge left of the state chips, and left out of theirs:  the chips tick down
   *   as he marks
   * - hidden only with the blues (`MARKED_SHOWS_AS`):  it counts in the blue badge
   * - outside a review (no inbox):  none
   * - the Phases section's:  its phases Owen marked in this pass, not done (epic `epic-engine` I147, I157);  the same
   *   blue badge, left out of the phase chips, and hidden only with the blues
   *   - a phase under way or being worked on is `progress` (I170), which the filter counts in that badge too, as an
   *     item's:  unless it's red or orange first (Owen's order)
   */
  readonly marked = createMemo((): ReadonlySet<Element> => {
    const marked = this.itemStates().filter((it) => it.item.id && this.isWithClaude(it))
    return marked.length ? new Set(marked.map((it) => it.item)) : NOTHING_MARKED
  })

  /**
   * The items its Close all closes, each with its finished word (epic `epic-engine` T158, I487;  `CloseAllRule`):
   * a Judgement calls section's DECIDED calls, an Issues section's FIXED and DONE issues, a Todos section's DONE and
   * FIXED todos, still waiting for his tick;  none for any other kind, or outside a review.
   */
  readonly closable = createMemo((): ClosableItem[] => {
    const kind = CloseAllRule.kindOf(this.kind)
    const client = this.reviewState.client
    if (!kind || !client || isServer) return []
    return this.itemStates().flatMap(({ item, state }) => {
      const live = this.reviewState.liveOf(item.id)
      const commented = client.commentsIn(item.id).length > 0
      if (!CloseAllRule.closes(kind, item, { state: state as ItemState, live, commented })) return []
      const word = CloseAllRule.wordOf(kind, item)
      return word ? [{ id: item.id, word }] : []
    })
  })

  /** Its items not marked in this pass:  what the state chips count and filter. */
  readonly unmarked = createMemo(() => this.itemStates().filter((it) => !this.marked().has(it.item)))

  /** "0. While you were out"'s lines by state (`news`):  `recent:2 attention:7`. */
  readonly newsCounts = createMemo((): ReadonlyMap<string, number> => {
    const pairs = (this.news ?? "").split(/\s+/).filter(Boolean)
    return new Map(pairs.map((pair) => [pair.split(":")[0]!, Number(pair.split(":")[1])]))
  })

  /** The states its unmarked items (or phases) are in, in the filter's order:  its state chips. */
  readonly present = createMemo((): ChipState[] => {
    const states = new Set<string>(
      this.kind === AWAY ? this.newsCounts().keys() : this.unmarked().map((it) => it.state)
    )
    if (this.marked().size) states.add(MARKED_SHOWS_AS)
    const order: readonly ChipState[] = this.kind === "phases" ? PHASE_FILTER_STATES : FILTER_STATES
    return order.filter((it) => states.has(it.state))
  })

  /** How many of its unmarked items are in each state. */
  readonly stateCounts = createMemo((): ReadonlyMap<string, number> => {
    const counts = new Map<string, number>()
    for (const { state } of this.unmarked()) counts.set(state, (counts.get(state) ?? 0) + 1)
    return counts
  })

  /**
   * The states showing:  every state there is now but those the reader turned off (`turnedOff`).
   * - NOTE: a choice can leave none of them now (the page's toolbar showed only red, and this section has none):
   *   then every item is hidden, and `3 hidden · show all` says so
   *   (Owen, 2026-10-10:  filter "everything on the page").
   *   Before, such a choice showed everything.
   */
  readonly showing = createMemo((): ReadonlySet<string> => {
    const present = this.present().map((it) => it.state as string)
    const off = this.turnedOff ?? []
    return new Set(present.filter((state) => !off.includes(state)))
  })

  /**
   * The items the filter hides (`StateFilter.hides()`):  a marked one goes with the blues (`MARKED_SHOWS_AS`);
   * never the one a link just landed on, or in (`linkedHere`), nor one Owen closed this visit and hasn't sent yet
   * (`LiveReview.heldInView`, epic `epic-engine` T80:  it folds away at his Send).
   */
  readonly hidden = createMemo(() => {
    const linked = this.linkedHere
    const marked = this.marked()
    return this.itemStates().filter(
      (it) =>
        StateFilter.hides(marked.has(it.item) ? MARKED_SHOWS_AS : it.state, this.showing()) &&
        !(linked && it.item.contains(linked)) &&
        // closed at his ✓ or x this visit:  kept in view, grey, until his Send (T80)
        !(it.item.id && this.reviewState.liveOf(it.item.id).heldInView)
    )
  })

  /** The items the filter hides, as elements:  each marked `data-epic-filtered` (`onFiltered()`). */
  get filteredItems(): readonly Element[] {
    return this.hidden().map((it) => it.item)
  }

  ////////////////
  // ## Element hooks
  ////////////////

  /**
   * Hidden for being EMPTY (`PageStages.hides()`, epic `epic-engine` P70):  a top-level section with nothing in it,
   * that you couldn't add to right now, drawn as nothing (`:state(hidden)`);  still in the file, and the tool reads it.
   * - read again on every layout change (the page's `layout`:  its children, and its `reviewing`, changing too)
   * - a link to it still shows it (`linkedHere`)
   */
  @E.cssState("hidden")
  get isHidden(): boolean {
    void this.layout
    return this.isConnected && PageStages.hides(this.domElement) && !this.linkedHere
  }

  /**
   * What a link last landed on (the page's `linked`), when it's this section or inside it:  shown, whatever would hide
   * it (epic `epic-engine` I191).
   * - Owen, 2026-10-31, on the rust epic's P2 To review chips:  "Clicking J2 is broken" -- J2 was in the Judgement
   *   calls, which the page's `phases` stage hid then
   */
  get linkedHere(): Element | null {
    const linked = this.pageSignals?.linked ?? null
    return linked && this.domElement.contains(linked) ? linked : null
  }

  /**
   * A link is landing on `target`, on this section's page (the docs runtime's `reveal()`):  the page remembers it, so
   * the section holding it shows it (`linkedHere`), until the reader filters that section again or a link lands
   * elsewhere.
   * - returns whether it was hidden:  the lander then waits for it to draw before measuring
   */
  @E.untracked
  showLinked(target: Element): boolean {
    const signals = this.pageSignals
    if (!signals) return false
    const hidden = !!target.closest("[data-epic-filtered]") || PageStages.hides(target)
    signals.linked = target
    return hidden
  }

  /** Its title has tools:  the Phases gear, a state filter with chips (or the marked badge alone), or its empty line. */
  @E.cssState("tools")
  get hasTools(): boolean {
    return this.kind === "phases" || this.hasFilter() || this.empty()
  }

  ////////////////
  // ## Rendering
  ////////////////

  /**
   * Follow the review inbox while connected (kept alive:  a removed one stops):
   * - an Overview sub-section, for its marks
   * - the Todos and Questions sections, for their new items
   * - every item section, for its items marked in this pass (epic `epic-engine` P43)
   * - "0. While you were out", for its Done reading (P62)
   * - the Phases section, for its phases marked or being worked on (epic `epic-engine` I147)
   */
  @E.whileConnected
  protected followReviews() {
    // an item section for its marked items too (P43);  the Phases section for its phases with Claude (I147)
    // "0. While you were out" for its Done reading (epic `epic-engine` I205:  without it, the button never drew)
    const follows = this.kind === "overview-part" || this.kind === "phases" || this.kind === AWAY || this.holdsItems()
    return follows ? this.reviewState.connect() : undefined
  }

  /**
   * The Phases section, while connected:  its to-do phases DRAG to another place by their title rows (epic
   * `epic-engine` P34, `PhaseDrag`), while the page is reviewed;  each drop a move mark, the page keeping the
   * moves not applied yet.
   */
  @E.whileConnected
  protected dragPhases() {
    if (this.kind !== "phases" || isServer) return undefined
    const client = () => this.reviewState.client
    return PhaseDrag.wire(this.domElement, {
      enabled: () => this.reviewState.reviewing(),
      move: (id, to) => void client()?.move(id, to),
      pending: () => client()?.pendingMoves ?? [],
      subscribe: (listener) => client()?.subscribe(listener) ?? (() => undefined)
    })
  }

  /**
   * Its runs' rounded ends and its filter's hidden items are the page sheet's (`EpicSection.runs.css`, P45):
   * registered once per page, by the first section to connect.
   */
  @E.whileConnected
  protected registerRunSheet() {
    if (isServer) return undefined
    // the runtime may still be loading as the first section connects
    void UI.load()
      .then((runtime) => {
        if (!runtime.styles.has(RUNS_PAGE_SHEET)) runtime.styles.register(RUNS_PAGE_SHEET, runsPageCSS, { page: true })
      })
      .catch((error: unknown) => console.error(error))
    return undefined
  }

  /** What the toolbar shows of it, as one string:  whether it's hidden, and its count's parts.  `announceCount()` follows it. */
  get toolbarFacts(): string {
    const count = this.count()
    const parts = count ? `${count.attention} ${count.replied ?? 0} ${count.running ?? 0}` : ""
    return `${this.isHidden ? "hidden" : "shown"} ${parts}`
  }

  /** The toolbar facts it last announced;  `undefined` before its first. */
  private announced: string | undefined

  /**
   * What the toolbar shows of it changed after its first:  say so (`COUNT_CHANGED`), so the docs runtime draws the
   * toolbar again from the live state, as its own chips draw (Owen, 2026-10-26:  "badges don't match up").
   * - a change of its markup re-counts the page by itself (the live update);  this is for the review inbox's, and for a
   *   section coming or going as a review starts and ends
   * - SIDE EFFECT:  dispatches on its DOM element
   */
  @E.onChange("toolbarFacts")
  protected announceCount(toolbarFacts: string) {
    const before = this.announced
    this.announced = toolbarFacts
    if (isServer || before === undefined || before === toolbarFacts) return
    this.domElement.dispatchEvent(new CustomEvent(COUNT_CHANGED, { bubbles: true, composed: true }))
  }

  /**
   * Mark each item its filter hides `data-epic-filtered`, which the page sheet hides and its runs step over (P45);
   * the marks come off again when it shows them, or when the section goes.
   * - an item newly hidden because Owen's ✓ or x is closing it (`LiveReview.closing`, epic `epic-engine` I306) folds
   *   away first (`ItemFold`), then hides;  one it folded unfolds if it shows again
   * - SIDE EFFECT:  writes the attribute on its items (light DOM):  page state, never in the file
   */
  @E.onChange("filteredItems")
  protected onFiltered(items: readonly Element[]) {
    if (isServer) return undefined
    const before = this.hiddenItems
    const shown = new Set(items)
    this.hiddenItems = items
    for (const item of before) if (!shown.has(item)) this.itemFold.show(item, FILTERED)
    const was = new Set(before)
    for (const item of items) {
      if (was.has(item) || this.itemFold.isFolding(item)) {
        if (!this.itemFold.isFolding(item)) item.setAttribute(FILTERED, "")
      } else if (item.id && this.reviewState.liveOf(item.id).closing) this.itemFold.fold(item, FILTERED)
      else item.setAttribute(FILTERED, "")
    }
    // the marks come off as the section goes;  a change keeps them, the next call sorting out what shows
    return () => {
      if (this.domElement.isConnected) return
      for (const item of this.hiddenItems) item.removeAttribute(FILTERED)
      this.hiddenItems = []
    }
  }

  /** The items its filter hid last (`onFiltered()`). */
  private hiddenItems: readonly Element[] = []

  /** Folds an item away as Owen's ✓ or x closes it (`onFiltered()`, I306). */
  private readonly itemFold = new ItemFold()

  render(): JSX.Element {
    // read once:  a section never changes its kind
    // (`render()`'s body runs once, untracked:  `UIComponent.onMount()`)
    const look = this.look()
    const kind = this.kind
    return this.renderFold({
      title: () => this.heading(),
      icon: look ? () => this.glyph.svg : undefined,
      // no count on the title:  the chips say the numbers (Owen, 2026-10-10:  "We can remove the (37/58) pill ...
      // since we have the numbers in the filters");  the Phases section's `4/53` too, since its chips (I157)
      tools:
        kind === "phases"
          ? () => (
              <>
                {this.emptyLine()}
                {this.filter()}
                <Show when={this.empty() && this.reviewState.reviewing() && this.newKind()}>
                  {(newKind) => this.newButton(newKind())}
                </Show>
                {/* Accept Phases, before the gear, while the phases are agreed (I180) */}
                {this.renderStageButton("phases", this.reviewState.reviewing)}
                {this.gear()}
              </>
            )
          : kind === "overview-part"
            ? () => this.reviewButtons()
            : kind === AWAY
              ? () => (
                  <>
                    {this.awayBadges()}
                    {this.doneReading()}
                  </>
                )
              : this.holdsItems()
                ? () => (
                    <>
                      {this.emptyLine()}
                      <Show when={kind === "tests" && this.reviewState.reviewing() && this.testing()}>
                        {(testing) => this.testButton(testing)}
                      </Show>
                      <Show when={this.reviewState.reviewing() && CloseAllRule.kindOf(kind)}>
                        {(closes) => this.closeAllButton(closes())}
                      </Show>
                      {this.filter()}
                      <Show when={this.reviewState.reviewing() && this.newKind()}>
                        {(newKind) => this.newButton(newKind())}
                      </Show>
                    </>
                  )
                : undefined,
      before: kind === "overview-part" ? () => this.saidNote() : undefined,
      after: () => (
        <>
          <Show when={this.hidden().length}>{this.hiddenNote()}</Show>
          {/* Claude's status cards (P13):  at the end of its body, above the note box */}
          <Show when={kind === "overview-part"}>
            <slot name={this.slotForName(STATUS_SLOT)} />
          </Show>
          <Show when={kind === "overview-part" && this.reviewState.reviewing()}>
            {this.reviewControl("note", "note-box")}
          </Show>
          <Show when={this.reviewState.reviewing() && this.newKind()}>{(newKind) => this.newItems(newKind())}</Show>
          <Show when={kind === "tests" && this.runsAll && this.reviewState.reviewing() && this.testing()?.left === 0}>
            {this.nextEpicLine()}
          </Show>
        </>
      )
    })
  }

  /**
   * The contents entry (`EpicFold.contentsEntry()`):
   * `3. Questions` with its kind's icon and its count, or an Overview sub-section's `1.2 <its title>`.
   * - read fresh from the page:  the count from its children now, never a memo a pending change hasn't reached yet
   *   (the live update re-reads the contents right after it patches)
   */
  contentsEntry(): ContentsEntry {
    const kind = this.domElement.getAttribute("kind") ?? ""
    const number = this.domElement.isConnected ? this.place(kind) : ""
    // "0. While you were out":  its title, and a red badge of what waits on Owen in it (P62)
    if (kind === AWAY) {
      const waiting = Number(this.domElement.getAttribute("waiting")) || 0
      return {
        label: EpicSection.titleText(this.domElement),
        icon: AWAY_ICON,
        count: { open: 1, total: 1, attention: Math.max(waiting, 1) }
      }
    }
    if (kind === "overview-part" || !(kind in SECTION_LOOKS))
      return { label: `${number} ${EpicSection.titleText(this.domElement)}`.trim() }
    const look = SECTION_LOOKS[kind as keyof typeof SECTION_LOOKS]
    const counted = kind === "phases" || (ITEM_KINDS as readonly string[]).includes(kind)
    const children = counted ? Array.from(this.domElement.querySelectorAll(COUNTED)) : []
    return {
      label: `${number}. ${this.translationForKey(look.title)}`,
      icon: look.icon,
      count: this.countOf(children)
    }
  }

  /**
   * With nothing in it:  a short line on its title saying what's missing, there while it's folded (epic `epic-engine`
   * P70).  A section only draws empty while you could add to it, or on a link to it.
   */
  private emptyLine(): JSX.Element {
    return (
      <Show when={this.empty()}>
        <span class={EMPTY} part={this.partForName("empty")}>
          {this.translationForKey(EMPTY_LINES[this.kind as keyof typeof EMPTY_LINES])}
        </span>
      </Show>
    )
  }

  /** The title:  `3. Questions`, an Overview sub-section's `1.2 <its title>`, or a report's own. */
  private heading(): JSX.Element {
    const look = this.look()
    if (look) return `${this.number()}. ${this.translationForKey(look.title)}`
    return (
      <>
        <Show when={this.number()}>
          <span class="number">{this.number()}</span>{" "}
        </Show>
        <slot name={this.slotForName("title")}>{this.title}</slot>
      </>
    )
  }

  ////////////////
  // ## The state filter
  ////////////////

  /**
   * A Todo, Questions, Issues or Manual tests section's NEW button, on its title, while reviewed:
   * comment dots, round, its name the tooltip;  the Phases section's too, while it has no phases (epic `epic-engine` P70).
   * - Owen, 2026-10-13:  "Remove "comment" icon from top header -- add it to question/todo/issue/test headers".
   * - A click opens the section, then the form at its end (`openNewForm()`).
   */
  private newButton(kind: NewKind): JSX.Element {
    const words = () => this.translationForKey("addNew", { kind: this.translationForKey(NEW_KIND_LOOKS[kind].label) })
    return (
      <button
        type="button"
        class={NEW_HERE}
        part={this.partForName("new-button")}
        aria-label={words()}
        data-tooltip={words()}
        onClick={(event) => {
          // a title's tool:  not a click on the title, which would fold it
          event.stopPropagation()
          this.openNewForm()
        }}
      >
        <ui-icon name="comment dots" />
      </button>
    )
  }

  ////////////////
  // ## Close all (epic `epic-engine` T158)
  ////////////////

  /**
   * The Judgement calls, Issues and Todos sections' Close all, on their title while reviewed and one waits for his
   * tick (Owen, 2026-11-23:  "1-click way to quickly e.g. close all "DECIDED" things in Js and "FIXED" in and "DONE" in
   * todos";  on each section's own title row, his choice):  "Close 12 decided", green outlined.
   * - each finished word counted apart, in the section's order:  "Close 1 fixed, 2 done" (I487)
   * - a click closes them at once, no confirm (`closeAll()`, I462)
   */
  private closeAllButton(kind: CloseAllKind): JSX.Element {
    const count = () => this.closable().length
    const things = () => this.closeThings(kind, this.closable())
    return (
      <Show when={count()}>
        <ui-button
          class={CLOSE_ALL_BUTTON}
          part={this.partForName("close-all")}
          color="green"
          appearance="basic"
          size="mini"
          icon="check double"
          data-tooltip={this.translationForKey("closeAllTip", { count: String(count()), things: things() })}
          onClick={(event: MouseEvent) => {
            // a title's tool:  not a click on the title, which would fold it
            event.stopPropagation()
            void this.closeAll(kind)
          }}
        >
          {this.translationForKey("closeAll", { counts: this.closeCounts(kind, this.closable()) })}
        </ui-button>
      </Show>
    )
  }

  /**
   * Close all, pressed:  no confirm (epic `epic-engine` I462;  Owen:  "Don't show this"):  every one drawn grey at once,
   * as his ✓ on each draws it, and closed by the page server in one edit (`ReviewClient.closeAll()`);  then a notice
   * with Undo, which puts them back (`undoCloseAll()`).
   * - only the ids counted now go:  the server closes those still closable, and says which it left
   * - NEVER throws:  a failed post is the client's notice
   */
  @E.untracked
  async closeAll(kind: CloseAllKind) {
    const client = this.reviewState.client
    const counted = this.closable()
    const ids = counted.map((each) => each.id)
    if (!client || !ids.length) return
    const answer = await client.closeAll(kind, ids)
    if (!answer) return
    const left = answer.left.length
      ? `  ${this.translationForKey("closedAllLeft", { count: String(answer.left.length) })}`
      : ""
    const batch = answer.batch
    const closed = new Set(answer.closed)
    const things = this.closeThings(
      kind,
      counted.filter((each) => closed.has(each.id.toLowerCase()))
    )
    PageNotices.show(`${this.translationForKey("closedAll", { count: String(answer.closed.length), things })}${left}`, {
      tone: "success",
      ms: NOTICE_MS,
      actions: batch
        ? [
            {
              text: this.translationForKey("closeAllUndo"),
              icon: "rotate left",
              click: () => {
                void client.undoCloseAll(batch).then((undone) => {
                  if (undone)
                    PageNotices.show(
                      this.translationForKey("closeAllUndone", { count: String(undone.restored.length) })
                    )
                })
              }
            }
          ]
        : []
    })
  }

  /** Close all's counts on section kind `kind`, a word each, in its order:  `1 fixed, 2 done` (I487). */
  private closeCounts(kind: CloseAllKind, items: readonly ClosableItem[]): string {
    return CloseAllRule.wordsIn(kind, items)
      .map(([word, count]) =>
        this.translationForKey("closeAllCount", {
          count: String(count),
          state: this.translationForKey(CLOSE_STATE_WORDS[word])
        })
      )
      .join(", ")
  }

  /** What Close all on section kind `kind` closes, `items`, in words:  `decided judgement calls`, `fixed or finished issues`. */
  private closeThings(kind: CloseAllKind, items: readonly ClosableItem[]): string {
    const [one, many] = CLOSE_THING_WORDS[kind]
    const states = CloseAllRule.wordsIn(kind, items).map(([word]) => this.translationForKey(CLOSE_THING_STATES[word]))
    return this.translationForKey("closeThings", {
      states: states.join(this.translationForKey("closeOr")),
      things: this.translationForKey(items.length === 1 ? one : many)
    })
  }

  ////////////////
  // ## Testing (epic `epic-engine` P51)
  ////////////////

  /**
   * The Manual tests section's button (`testButton()`), as things stand;  `undefined` with no open test:
   * - `open`:  open tests;  `left`:  those Owen hasn't answered (no mark of his yet)
   * - `prepared`:  every open test written out by Start testing (`<epic-item prepared>`)
   * - `preparing`:  Start testing's request is on its way or under way;  `queued`:  nobody has taken it yet
   */
  readonly testing = createMemo((): TestingState | undefined => {
    if (this.kind !== "tests" || isServer) return undefined
    const open = this.count()?.open
    if (!open) return undefined
    const running = this.reviewState.running()
    return {
      open,
      left: TestQueue.leftIds(this.domElement, this.reviewState.isMarked).length,
      prepared: TestQueue.isPrepared(this.domElement),
      preparing: !!running,
      queued: !!running?.queued
    }
  })

  /** Start testing's request is under way:  what `onPrepared()` follows. */
  get isPreparing(): boolean {
    return !!this.testing()?.preparing
  }

  /** Start testing was pressed on this visit, and its request hasn't finished:  the first test opens when it does. */
  private pressedStart = false

  /** The address asked for a run across every epic (`?test=1&all=1`, `epic test --all`):  read as it connects. */
  readonly runsAll = !isServer && EpicSection.testQuery() === TEST_ALL

  /** The next epic with open tests, for a run across every epic;  `null` once asked and none is left. */
  @E.state accessor nextEpic: TestsEntry | null | undefined = undefined

  /**
   * The Manual tests section's button (Owen, 2026-10-29, Q53:  "The 'Start testing' button in header of Manual Testing
   * could just do the grunt work for fleshing out what exactly I need to do for the test, screenshots, etc."):
   * - "Start testing · 9" (blue):  Claude prepares them (`startTesting()`)
   * - "Preparing tests" (its icon turning) while that runs;  a click calls it off
   * - every open test prepared:  "Focus on the tests · 3 left" ("Focus on the tests · 9" with none left), opening Focus
   *   mode on them (Q65 A)
   */
  private testButton(state: () => TestingState): JSX.Element {
    const words = () => {
      const testing = state()
      return testing.preparing
        ? this.translationForKey("preparingTests")
        : testing.prepared
          ? this.translationForKey(testing.left ? "focusTests" : "focusAllTests", {
              count: testing.left || testing.open
            })
          : this.translationForKey("startTesting", { count: testing.open })
    }
    return (
      <ui-button
        class={START_TESTING}
        part={this.partForName("start-testing")}
        color="blue"
        appearance={state().prepared && !state().preparing ? undefined : "basic"}
        size="mini"
        icon={state().preparing ? "circle notch" : state().prepared ? "bullseye" : "flask"}
        data-busy={state().preparing ? "" : undefined}
        onClick={(event: MouseEvent) => {
          // a title's tool:  not a click on the title, which would fold it
          event.stopPropagation()
          this.startTesting()
        }}
      >
        {words()}
      </ui-button>
    )
  }

  /**
   * Press the button:
   * - while preparing:  call it off ("nevermind")
   * - every open test prepared, nothing new since:  straight to Focus mode (`openNext()`)
   * - else Start testing's request for now;  the first test opens when it's done (`onPrepared()`)
   */
  @E.untracked
  startTesting() {
    const client = this.reviewState.client
    const testing = this.testing()
    if (!client || !testing) return
    if (testing.preparing) {
      this.pressedStart = false
      void client.cancel(this.id ?? "")
      return
    }
    if (testing.prepared) return this.openNext()
    this.pressedStart = true
    void client.prepareTests()
  }

  /**
   * Open Focus mode on the Tests tab, on the first test Owen hasn't answered (`TestQueue.nextId()`), in his order
   * (decision Q65, A):  `epic-focus-asked`, which `<epic-page>` hears.
   * - SIDE EFFECT:  dispatches on its DOM element
   */
  @E.untracked
  private openNext() {
    const id = TestQueue.nextId(this.domElement, this.reviewState.isMarked)
    if (!id) return
    const ask: FocusAsk = { tab: "tests", item: id }
    this.domElement.dispatchEvent(new CustomEvent(FOCUS_ASKED, { detail: ask, bubbles: true, composed: true }))
  }

  /**
   * Start testing's request finished:  Focus mode opens on the first test (Owen, Q53:  then the page "opens the first
   * test";  Q65 A:  in Focus mode);  while he's typing, a notice says the tests are ready instead, and the button opens it.
   * - only for a press on this visit:  a request another window asked for, or one called off, opens nothing
   */
  @E.onChange("isPreparing")
  protected onPrepared(preparing: boolean) {
    if (preparing || !this.pressedStart || isServer) return
    this.pressedStart = false
    if (!TestQueue.openIds(this.domElement).length) return
    if (TestQueue.isTyping()) return this.reviewState.client?.notify(this.translationForKey("testsReady"))
    this.openNext()
  }

  /** It can press its button by itself:  the page reviewed, a test open.  What `pressFromAddress()` follows. */
  get canStartTesting(): boolean {
    return this.reviewState.reviewing() && !!this.testing()
  }

  /**
   * The address's `?test=1` (`epic test <epic>`, an old test run's link) presses the button once, as soon as it can;
   * the query then leaves the address, so a reload doesn't ask again (`all` stays, for the next epic's link).
   */
  @E.onChange("canStartTesting")
  protected pressFromAddress(can: boolean) {
    if (!can || isServer || this.kind !== "tests" || !new URLSearchParams(location.search).has(TEST_QUERY)) return
    const url = new URL(location.href)
    url.searchParams.delete(TEST_QUERY)
    if (this.runsAll) url.searchParams.set(ALL_QUERY, "1")
    history.replaceState(history.state, "", url.href)
    this.startTesting()
  }

  /** Every test here answered, in a run across every epic:  what `findNextEpic()` follows. */
  get isAllAnswered(): boolean {
    return this.runsAll && this.testing()?.left === 0
  }

  /** Every test answered, in a run across every epic:  ask the page server which epic has open tests next. */
  @E.onChange("isAllAnswered")
  protected findNextEpic(answered: boolean) {
    const client = this.reviewState.client
    if (!answered || !client || this.nextEpic !== undefined) return
    const here = location.pathname
    void client.openTests().then((entries) => {
      this.nextEpic = entries.find((entry) => !here.endsWith(entry.page.replace(/^\//, ""))) ?? null
    })
  }

  /** The section's last line in a run across every epic:  the next epic with open tests, or that none is left. */
  private nextEpicLine(): JSX.Element {
    return (
      <Show when={this.nextEpic !== undefined}>
        <p class={NEXT_EPIC} part={this.partForName("next-epic")}>
          <Show when={this.nextEpic} fallback={this.translationForKey("noEpicLeft")}>
            {(next) => (
              <a href={`${next().page}?${TEST_QUERY}=1&${ALL_QUERY}=1`}>
                {this.translationForKey("nextEpic", { epic: next().epic, count: next().open })}
              </a>
            )}
          </Show>
        </p>
      </Show>
    )
  }

  /**
   * The address's `?test=`:  `1` (any value), `all` (`?test=all`, or `?test=1&all=1` as `epic test --all` writes it,
   * or `all=1` left after it pressed the button), or `undefined` for none.
   */
  private static testQuery(): string | undefined {
    const query = new URLSearchParams(location.search)
    const value = query.get(TEST_QUERY)
    if (query.has(ALL_QUERY) || value === TEST_ALL) return TEST_ALL
    return value === null ? undefined : "1"
  }

  /** Open this section, then its new item form, on screen, its title field ready. */
  @E.untracked
  private openNewForm() {
    void this.reveal().then(() =>
      E.afterSolidUpdate(() => {
        const box = this.newItem
        if (!box) return
        box.editing = undefined
        this.editingNew = undefined
        box.open = true
        E.beforeNextPaint(() => box.scrollIntoView({ block: "nearest" }))
      })
    )
  }

  /**
   * The filter's chips:  one per state its items are in, with how many, solid while they show
   * (`<epic-state-filter>`, the one chip element:  epic `epic-engine` P3);  a click comes back as `epic-state-changed`.
   * - the items marked in this pass in its blue badge, left of the chips:  the blues' chip (P43, I242)
   */
  private filter(): JSX.Element {
    return (
      <Show when={this.hasFilter()}>
        <span class={FILTER} part={this.partForName("filter")}>
          <epic-state-filter
            counts={[...this.stateCounts()].map(([state, count]) => `${state}:${count}`).join(" ")}
            shown={this.turnedOff ? [...this.showing()].join(" ") : undefined}
            marked={this.marked().size || undefined}
            phases={this.kind === "phases" ? "" : undefined}
          />
        </span>
      </Show>
    )
  }

  /** Under a filtered list:  `3 hidden · show all` (`<epic-hidden-note>`);  a click shows everything (`onShowAll()`). */
  private hiddenNote(): JSX.Element {
    return <epic-hidden-note part={this.partForName("hidden-note")} count={this.hidden().length} />
  }

  ////////////////
  // ## The Phases section
  ////////////////

  /**
   * The Phases title's gear (`EpicFold.renderGear()`, I166), last in its row:
   * "Show each phase's files" and "... checks", ticked while every phase shows them.
   */
  private gear(): JSX.Element {
    return this.renderGear({
      title: () => this.translationForKey("gearTip"),
      entries: () =>
        PHASE_FIELDS.map((it) => ({
          value: it.field,
          text: this.translationForKey(it.every),
          isOn: !!phaseFields.everyPhase()[it.field]
        })),
      pick: (field) => this.flip(field as PhaseFieldName)
    })
  }

  /** The Phases section's fields to show:  each field's custom property, `block` while every phase shows it. */
  protected foldStyle(): Record<string, string> | undefined {
    if (this.kind !== "phases") return undefined
    const shown = phaseFields.everyPhase()
    const style: Record<string, string> = {}
    for (const it of PHASE_FIELDS) if (shown[it.field]) style[it.property] = "block"
    return style
  }

  ////////////////
  // ## Review (an Overview sub-section)
  ////////////////

  /** "0. While you were out"'s badges, at the title's end:  how much is new, by colour;  a click filters its lines (`news`). */
  private awayBadges(): JSX.Element {
    return (
      <Show when={this.news}>
        <span class={FILTER} part={this.partForName("filter")}>
          <epic-state-filter counts={this.news} shown={this.turnedOff ? [...this.showing()].join(" ") : undefined} />
        </span>
      </Show>
    )
  }

  /** "0. While you were out"'s Done reading, at the title's end, while the page is reviewed (P62). */
  private doneReading(): JSX.Element {
    return (
      <Show when={this.reviewState.reviewing()}>
        <epic-review of={this.id} shows="buttons" buttons="away" part={this.partForName("review-buttons")} />
      </Show>
    )
  }

  /**
   * "0. While you were out" opens by itself the first time a page shows it (P62):  it's what you came back to read;
   * once, after it first draws.
   * - folded or opened by hand since:  stays as you left it (`FOLD_KEY`, the docs runtime's memory of a page's folds)
   */
  @E.onChange("isReady")
  protected onAwayReady(isReady: boolean) {
    if (!isReady || this.kind !== AWAY || this.hasOpenedAway) return
    this.hasOpenedAway = true
    if (this.id && this.id in EpicSection.saved(FOLD_KEY)) return
    E.afterSolidUpdate(() => void this.expand())
  }

  /** "0. While you were out" opened itself already (`onAwayReady()`). */
  private hasOpenedAway = false

  /** The review buttons at the title's end:  Make Todo, Revisit. */
  private reviewButtons(): JSX.Element {
    return <Show when={this.reviewState.reviewing()}>{this.reviewControl("buttons", "review-buttons")}</Show>
  }

  /** A marked note, at the top of its body. */
  private saidNote(): JSX.Element {
    return (
      <Show when={this.reviewState.reviewing() && (this.reviewState.noted() || this.reviewState.takenNote())}>
        {this.reviewControl("said", "said")}
      </Show>
    )
  }

  /** One of its review controls (`<epic-review>`):  what it `shows`, as its `part`. */
  private reviewControl(shows: ReviewShows, part: "review-buttons" | "note-box" | "said"): JSX.Element {
    return <epic-review of={this.id} shows={shows} buttons="part" part={this.partForName(part)} />
  }

  ////////////////
  // ## New items (the Todos and Questions sections:  epic `airplane` P2)
  ////////////////

  /**
   * At the end of the Todos or Questions section, while reviewed:
   * - the new items of its kind waiting to be made (`newItemList()`)
   * - then its New todo / New question button, or the form it opened (`<epic-new-item>`)
   */
  private newItems(kind: NewKind): JSX.Element {
    return (
      <>
        {this.newItemList(kind)}
        <epic-new-item
          ref={[
            (element: HTMLElement) => (this.newItem = element as typeof this.newItem),
            (element: HTMLElement) =>
              element.addEventListener("epic-new-closed", (() => (this.editingNew = undefined)) as EventListener)
          ]}
          adds={kind}
          part={this.partForName("new-item")}
        />
      </>
    )
  }

  /**
   * The new items of one kind waiting to be made, each a card:
   * its icon, "Todo" or "Question", its title, its note, what it's about (a link), then Edit and Remove.
   * - the fill rule (decision Q20):  dashed until sent, outlined once sent
   * - draws nothing while none waits
   */
  private newItemList(kind: NewKind): JSX.Element {
    const items = () => this.reviewState.newItems(kind).filter((item) => item.id !== this.editingNew)
    return (
      <Show when={items().length}>
        <ul class={NEW_LIST} part={this.partForName("new-list")}>
          <For each={items()} keyed={(it) => it.id}>
            {(it) => (
              <li class={NEW_CARD} data-fill={this.isSent(it()) ? "outline" : "dashed"}>
                <ui-icon name={NEW_KIND_LOOKS[it().kind].icon} />
                <span class="what">{this.translationForKey(NEW_KIND_LOOKS[it().kind].label)}</span>
                <span class="title">{it().title}</span>
                <span class="tools">
                  <button
                    type="button"
                    data-tooltip={this.translationForKey("newEdit")}
                    aria-label={`${this.translationForKey("newEdit")}:  ${it().title}`}
                    onClick={() => this.editNew(it())}
                  >
                    <ui-icon name="pen" />
                  </button>
                  <button
                    type="button"
                    data-tooltip={this.translationForKey("newRemove")}
                    aria-label={`${this.translationForKey("newRemove")}:  ${it().title}`}
                    onClick={() => void this.reviewState.client?.removeNew(it().id)}
                  >
                    <ui-icon name="trash can" />
                  </button>
                </span>
                <Show when={it().note}>{(note) => <p class="note">{note()}</p>}</Show>
                <Show when={it().near}>
                  {(near) => (
                    <a class="about" href={`#${near() === SUMMARY_ID ? SUMMARY_LINK : near()}`}>
                      {this.translationForKey("newAbout", {
                        id: near() === SUMMARY_ID ? near() : near().toUpperCase()
                      })}
                    </a>
                  )}
                </Show>
              </li>
            )}
          </For>
        </ul>
      </Show>
    )
  }

  /** Has waiting `item` gone with a send? */
  private isSent(item: NewItem): boolean {
    return this.reviewState.client?.isSent(item) ?? false
  }

  /** Edit on a waiting card:  the section's `<epic-new-item>` opens its form on it. */
  @E.untracked
  private editNew(item: NewItem) {
    const box = this.newItem
    if (!box) return
    box.editing = item.id
    this.editingNew = item.id
    box.open = true
  }

  /** The kind of new item this section takes (`todo` in Todos, `question` in Questions);  none for any other. */
  private newKind(): NewKind | undefined {
    const kind = this.kind
    return (Object.keys(NEW_KIND_LOOKS) as NewKind[]).find((each) => NEW_KIND_LOOKS[each].section === kind)
  }

  ////////////////
  // ## Behaviour
  ////////////////

  /** An entry of its gear menu, picked:  show or hide `field` in every phase, and remember it. */
  @E.untracked
  private flip(field: PhaseFieldName) {
    phaseFields.setEveryPhase(field, !phaseFields.everyPhase()[field])
  }

  /** One of its state chips, clicked (`<epic-state-filter>`'s `epic-state-changed`). */
  @E.on(STATE_PICK, { target: "renderRoot" })
  protected onStatePick(event: CustomEvent<StatePickDetail>) {
    event.stopPropagation()
    // the item at the window's top stays put as its list filters (I350)
    void ScrollAnchor.keep(() => this.pickState(event.detail.state, event.detail.how))
  }

  /** A state chip, clicked:  what shows next, by `StateFilter.nextShown()`'s rule;  ⌥-clicked, only its state. */
  @E.untracked
  private pickState(state: string, how: ChipPick = "click") {
    const present = this.present().map((it) => it.state as string)
    const next = StateFilter.nextShown(present, [...this.showing()], state, how)
    this.showStates(next)
  }

  /** "Show all", under a filtered list (`<epic-hidden-note>`'s `epic-all-showing`). */
  @E.on(SHOW_ALL, { target: "renderRoot" })
  protected onShowAll(event: Event) {
    event.stopPropagation()
    void ScrollAnchor.keep(() => this.showStates(undefined))
  }

  /** The states "0. While you were out" hides, for `EpicFold.css`:  its lines may not be loaded yet, so a rule hides them. */
  get awayHides(): string {
    if (this.kind !== AWAY || !this.turnedOff) return ""
    const showing = this.showing()
    return this.present()
      .map((it) => it.state as string)
      .filter((state) => !showing.has(state))
      .join(" ")
  }

  /** Say which of "0. While you were out"'s states are hidden, on its element (`AWAY_HIDES`). */
  @E.onChange("awayHides")
  protected onAwayHides(hides: string) {
    if (isServer) return
    if (hides) this.domElement.setAttribute(AWAY_HIDES, hides)
    else this.domElement.removeAttribute(AWAY_HIDES)
  }

  /**
   * Show its items in `states` only;  none:  every state, now and as new ones come.
   * - Remembers what that turns OFF (`turnedOff`):  the states there are now and not in `states`, and those turned
   *   off before that have no items now;  a state it doesn't name and has no items shows once it has some.
   * - Remembered for this page;  `epic-filter-changed` tells the page (its toolbar's chips follow).
   * - Its DOM element's `showStates()`:  the page's toolbar filters every section through it.
   */
  @E.untracked
  showStates(states: readonly string[] | undefined) {
    const present = this.present().map((it) => it.state as string)
    // a colour `states` turns on is on, a state of it with no items now too
    const colorsOn = new Set((states ?? []).map((state) => StateFilter.colorOf(state)))
    const absentOff = (this.turnedOff ?? []).filter(
      (state) => !present.includes(state) && !colorsOn.has(StateFilter.colorOf(state))
    )
    const off = states ? [...absentOff, ...present.filter((state) => !states.includes(state))] : []
    this.turnedOff = off.length ? off : undefined
    // the reader filtered again:  a linked item here no longer stays in sight
    if (this.linkedHere && this.pageSignals) this.pageSignals.linked = null
    this.send("epic-filter-changed", { states: states ? [...states] : undefined })
    const id = this.id
    if (!id) return
    const saved: Record<string, readonly string[]> = { ...EpicSection.savedFilters() }
    if (off.length) saved[id] = off
    else delete saved[id]
    EpicSection.save(FILTER_KEY, saved)
  }

  /** Its chips' states and whether each shows, the Phases section's too (`DOMEpicSectionElement.chipStates`). */
  @E.untracked
  chipStates(): { state: string; on: boolean }[] {
    const showing = this.showing()
    return this.present().map((it) => ({ state: it.state as string, on: showing.has(it.state) }))
  }

  /**
   * Its state filter, for the page's toolbar (`DOMEpicSectionElement.stateFilter`):
   * each state its items are in, how many, and whether they show;  none without items.
   * - the items marked in this pass left out:  `markedCount` counts them
   */
  @E.untracked
  stateFilter(): StateFilterEntry[] | undefined {
    // the toolbar's chips are the items':  a phase's states are its own section's alone (I157)
    if (!this.holdsItems()) return undefined
    const present = this.present() as FilterState[]
    if (!present.length) return undefined
    const counts = this.stateCounts()
    const showing = this.showing()
    return present.map((it) => ({
      state: it.state,
      color: it.color,
      count: counts.get(it.state) ?? 0,
      on: showing.has(it.state)
    }))
  }

  ////////////////
  // ## Helpers
  ////////////////

  /** It draws a state filter:  chips, or items marked in this pass (their badge). */
  private hasFilter(): boolean {
    return this.present().length > 0 || this.marked().size > 0
  }

  /**
   * Is `it` with Claude (`marked()`)?  An item, or a phase not done, marked in this pass.
   */
  private isWithClaude(it: { item: Element; state: ChipStateName }): boolean {
    // closing at his ✓ or x (I306):  it filters as it draws, grey, so it folds away with the greys
    if (it.item.localName !== "epic-phase")
      return this.reviewState.isMarked(it.item.id) && !this.reviewState.liveOf(it.item.id).closing
    return it.state !== "recent" && it.state !== "old" && this.reviewState.isMarked(it.item.id)
  }

  /** A kind that holds items (Questions ... Manual tests). */
  private holdsItems(): boolean {
    return (ITEM_KINDS as readonly string[]).includes(this.kind ?? "")
  }

  /** Its number by its place now, as `kind`:  `3`, or an Overview sub-section's `1.2`;  "" unplaced, or a report. */
  private place(kind: string | undefined): string {
    const parent = this.domElement.parentElement
    if (!parent || kind === REPORT || kind === AWAY) return ""
    if (kind === "overview-part") {
      const own = EpicSection.placeOf(this.domElement, ":scope > epic-section")
      const overview = EpicSection.placeOf(parent, NUMBERED_BLOCKS) || 1
      return `${overview}.${own}`
    }
    return String(EpicSection.placeOf(this.domElement, NUMBERED_BLOCKS, { shown: true }))
  }

  /** A kind that's counted:  items, or phases.  A method:  memos above call it as they're made. */
  private counts(): boolean {
    return this.kind === "phases" || this.holdsItems()
  }

  /**
   * The count of `children` (items, or phases);  none without any.
   * - `open`:  any status but `CLOSED_STATUSES`'
   * - `attention`:  those that need the person (`NEEDS_PERSON`:  red, or orange, their turn to pick), an item by its state AS
   *   DRAWN (`drawnStateOf()`), as its section's chips count it (Owen, 2026-10-26:  "badges don't match up"):
   *   - one being worked on is blue, not red
   *   - one Owen marked in this pass is with Claude (the blue badge), in neither
   * - `replied`:  of those, the orange and light orange ones (`ORANGE_STATES`)
   * - `running`:  the phases drawn blue (`PhaseState.of()`, I170):  under way or being worked on (I147), and needing
   *   nothing of Owen first, nor changed since he looked;  a phase drawn red counts in `attention`
   */
  private countOf(children: readonly Element[]): SectionCount | undefined {
    if (!children.length) return undefined
    const open = children.filter(
      (child) => !(CLOSED_STATUSES as readonly string[]).includes(child.getAttribute("status") ?? "")
    ).length
    // an item Owen marked in this pass is with Claude (the blue badge), as its section's chips leave it out (P43)
    const states = children.map((child) =>
      child.localName === "epic-phase"
        ? child.id && !PhaseStatuses.isFinished(child.getAttribute("status")) && this.reviewState.isMarked(child.id)
          ? "marked"
          : this.phaseStateOf(child)
        : child.localName !== "epic-item"
          ? (child.getAttribute("state") ?? "")
          : child.id && this.reviewState.isMarked(child.id)
            ? "marked"
            : this.drawnStateOf(child)
    )
    const attention = states.filter((state) => NEEDS_PERSON.has(state)).length
    const replied = states.filter((state) => ORANGE_STATES.has(state)).length
    // a phase drawn blue (I170):  under way or worked on, and neither red nor orange first
    const running = children.filter((child, at) => child.localName === "epic-phase" && states[at] === "progress").length
    return { open, total: children.length, attention, replied, running }
  }

  /**
   * `element`'s place, from 1, among its parent's children matching `selector`;  0 when it isn't one.
   * - `shown`:  among those that show only (`PageStages.hides()`):  Questions is `2.` after a hidden Phases, not `3.`
   */
  private static placeOf(element: Element, selector: string, { shown = false } = {}): number {
    const siblings = Array.from(element.parentElement?.querySelectorAll(selector) ?? []).filter(
      (sibling) => !shown || !PageStages.hides(sibling)
    )
    return siblings.indexOf(element) + 1
  }

  /**
   * An item's state AS DRAWN, as its id chip shows it:  `DrawnState.of()`, its attributes and the live inbox
   * (worked on:  blue;  Owen's urgency not applied yet), the ONE rule every count uses.
   */
  private drawnStateOf(item: Element): ItemStateName {
    return DrawnState.of(DrawnState.fieldsOf(item), this.reviewState.liveOf(item.id))
  }

  /**
   * A phase's state as DRAWN (`PhaseState.of()`, epic `epic-engine` I170):  its attributes, and the review inbox now
   * (Claude at work on it, its updates marked Seen);  the rule its own status circle draws by too.
   */
  private phaseStateOf(phase: Element): PhaseStateName {
    return PhaseState.of(PhaseState.fieldsOf(phase), {
      workedOn: !!phase.id && this.reviewState.liveOf(phase.id).workedOn,
      isSeen: (id) => this.reviewState.markOf(id)?.action === "seen"
    })
  }

  /** The states turned off as last left on this page, by section id;  none without storage. */
  private static savedFilters(): Record<string, readonly string[]> {
    const saved = EpicSection.saved(FILTER_KEY)
    const filters: Record<string, readonly string[]> = {}
    for (const [id, states] of Object.entries(saved)) if (Array.isArray(states)) filters[id] = states as string[]
    return filters
  }

  /** This page's JSON under `prefix`;  `{}` without storage, or for bad JSON. */
  private static saved(prefix: string): Record<string, unknown> {
    const value = PrefStore.getAt(prefix + location.pathname)
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
  }

  /** Keep `value` for this page under `prefix`, as JSON;  a browser that blocks storage keeps it for the visit. */
  private static save(prefix: string, value: object) {
    PrefStore.setAt(prefix + location.pathname, value)
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface EpicSection extends E.AttributeValues<EpicSectionVocabulary> {}

/** No counted children:  a kind that isn't counted, or a server render.  One list, so a recount keeps it. */
const NOTHING_COUNTED: readonly Element[] = []

/** No items marked in this pass.  One set, so a recount keeps it. */
const NOTHING_MARKED: ReadonlySet<Element> = new Set()

/** Name of the page sheet that draws its runs' rounded ends and hides what its filter hides (`EpicSection.runs.css`). */
const RUNS_PAGE_SHEET = "epic-section-runs"

/** The attribute each item the filter hides gets:  page state, kept by the live patch. */
const FILTERED = "data-epic-filtered"

/** Class of the Manual tests section's Start testing. */
const START_TESTING = "start-testing"

/** Class of a section's Close all button (`closeAllButton()`, T158). */
const CLOSE_ALL_BUTTON = "close-all"

/** How long Close all's notice, and its Undo, stays (ms):  longer than a plain notice, so there's time to undo. */
const NOTICE_MS = 12_000

/** Each finished word in Close all's button, a text key:  `Close 12 decided`. */
const CLOSE_STATE_WORDS = {
  decided: "closeDecided",
  fixed: "closeFixed",
  done: "closeDone"
} as const satisfies Record<CloseWord, string>

/** Each finished word in Close all's tooltip and notice, a text key:  `fixed or finished issues`. */
const CLOSE_THING_STATES = {
  decided: "closeThingDecided",
  fixed: "closeThingFixed",
  done: "closeThingDone"
} as const satisfies Record<CloseWord, string>

/** Each Close all's things, one and several, text keys:  `judgement call(s)`. */
const CLOSE_THING_WORDS = {
  judgements: ["closeJudgementOne", "closeJudgements"],
  issues: ["closeIssueOne", "closeIssues"],
  todos: ["closeTodoOne", "closeTodos"]
} as const satisfies Record<CloseAllKind, readonly [string, string]>

/** Class of the Manual tests section's last line in a run across every epic. */
const NEXT_EPIC = "next-epic"

/** An item Close all closes, and the finished word it's closed in (`EpicSection.closable()`). */
type ClosableItem = { id: string; word: CloseWord }

/** The Manual tests section's button, as things stand (`EpicSection.testing()`). */
type TestingState = { open: number; left: number; prepared: boolean; preparing: boolean; queued: boolean }

/** Classes of the waiting new items (`newItemList()`):  the list, a card. */
const NEW_LIST = "new-list"
const NEW_CARD = "new-card"

/** Where a waiting item's link to the summary goes:  it has no id, so the Overview it opens. */
const SUMMARY_LINK = "overview"

/** "0. While you were out"'s icon on the toolbar (P62):  one in `ICONS`. */
const AWAY_ICON = "bed"

/** The states "0. While you were out" hides right now:  page state on its element, never in the file. */
const AWAY_HIDES = "data-away-hides"
