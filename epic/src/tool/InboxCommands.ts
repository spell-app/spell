import { existsSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"

import { waitUntil } from "spell/util/timing"
import { SRV } from "spell/server"
import { EpicCommandError, duration, stringFlag } from "spell/epic/command/command.types"
import { ThreadFacts } from "spell/epic/comments"
import { EpicHome } from "spell/epic/config/EpicHome"
import { PageInboxes } from "spell/epic/tools/PageInboxes"
// Import directly:  the page client's pure helpers, never its barrel (the browser's `ReviewClient`)
import { isInstantDue, pickedLetters, setLetter, setPicksOf } from "spell/epic/review/review.types"
// the words' pictures alone:  the review barrel is the browser client's
import { Pictures } from "spell/epic/review/Pictures"

import {
  CALM_ID,
  PlanDocError,
  type ItemDescription,
  type KeptNote,
  type MarkResult,
  type OptionCard
} from "./planDoc.types"

import { CommentList, CommentsError, type Comment, type IdentifiedComment } from "./CommentList"
import { GuideInbox, type GuideSend } from "./GuideInbox"
import { OptionSets } from "./OptionSets"
import type { PlanDoc } from "./PlanDoc"
import { removedCommentLine } from "./PlanDocFiles"
import type { PlanReader } from "./PlanReader"
import type { Flags, PlanDocCommands } from "./PlanDocCommands"
import { AuthorWords } from "./AuthorWords"
import { PlanItem } from "./PlanItem"
import {
  ACTIONS,
  InboxError,
  ReviewInbox,
  type DoingItem,
  type ListedMark,
  type ListedUrgency,
  type PickFields,
  type StepOutput,
  type TakenWork
} from "./ReviewInbox"
import { FEEDBACK, SeeAlso, epicNamed } from "./SeeAlso"

/****************
 * ### `InboxCommands`
 * `epic inbox [<what>] <name>[#<id>] ...` (`inbox <name> [<what> ...]`, the tool's order):  the review inbox of an
 * epic's doc (`ReviewInbox`),
 * from Claude's side;  `<what>` none prints it.
 * - every inbox write goes through `ReviewInbox.update()` (the inbox's lock);
 *   doc edits through `PlanDocCommands.edit()` (the doc's)
 * - the session's commands (`wait`, `apply`, `working`, `done`, `clear`) stamp its heartbeat (`touchListening()`):
 *   a session busy between `wait`s still counts as listening
 * - the loop, step by step:  `templates/epics/plan-doc.md`, "Review inbox"
 * - Prints through its owner (`PlanDocCommands`), whose files and edits it uses:  NOT a command line of its own.
 * - From the docs tools' `plan-doc.js` `inbox()`, `printInbox()`, `waitForWork()`, `printWork()`,
 *   `applyInbox()` (epic `epic-components`, P7).
 ****************/
export class InboxCommands {
  /** the command line this belongs to:  its files, edits and output */
  readonly owner: PlanDocCommands

  constructor(owner: PlanDocCommands) {
    this.owner = owner
  }

  /**
   * `inbox <name> [<what> ...]`:  the review inbox of epic `name`'s doc at `file`;
   * resolves to the exit code (`undefined` for 0).
   * - throws a `PlanDocError` for an unknown `what`, or a missing argument
   * - `name` may be an old name:  read as today's (`epicNamed()`:  `guide-changes` is `feedback`), as `findDoc()`
   *   found `file`
   */
  async run(asked: string, file: string, [what, ...args]: string[], flags: Flags): Promise<number | void> {
    const name = epicNamed(asked)
    const path = ReviewInbox.pathFor(file)
    switch (what) {
      case undefined:
        return this.print(name, this.owner.read(file), file, Boolean(flags.json))
      case "watch": {
        const session = stringFlag(flags.session) ?? EpicHome.sessionId()
        if (!session)
          throw new PlanDocError(
            "watch as which session?  --session <id> (no $CLAUDE_CODE_SESSION_ID or $CODEX_THREAD_ID)"
          )
        ReviewInbox.update(path, (box) => box.setListening(session))
        return this.owner.print(`listening:  session ${session}`)
      }
      case "ignore":
        ReviewInbox.update(path, (box) => box.setListening(null))
        return this.owner.print("listening:  nobody")
      case "status":
        return this.status(file, args, flags)
      case "wait":
        return this.waitForWork(name, file, flags)
      case "apply":
        // `--all`:  sent or not, as if Owen had pressed Send first (`/airplane land`:  nobody to send to, on a plane)
        if (flags.all) ReviewInbox.update(path, (box) => box.markSent())
        return this.apply(name, file, args)
      case "working": {
        const id = this.workingKey(file, this.owner.need(args[0], "an item id"))
        const on = this.owner.need(args[1], "on | off")
        if (!["on", "off"].includes(on)) throw new PlanDocError(`working ${id} on | off, not '${on}'`)
        this.setWorking(file, id, on === "on")
        return this.owner.print(`${shown(id)} working:  ${on}`)
      }
      case "done":
      case "clear":
        return this.finish(file, what, args, flags)
      default:
        throw new PlanDocError(
          `inbox what?  watch | ignore | wait | apply | status | working | done | clear (not '${what}')`
        )
    }
  }

  /**
   * The page's spinner on item `id` of the doc at `file`, on or off (`inbox working`;  `status` too):
   * the inbox's `working` entry, and the session's heartbeat.
   * - a comment's id (`C3`;  `c3`, `cm3` too):  its thread's "Claude: thinking…" stub instead
   *   (`CommentList.setWorking()`);  `done` turns it off too.  Throws when there's no such comment.
   * - SIDE EFFECT:  writes the inbox, under its lock
   */
  /**
   * `inbox status <name> "<text>" [--items q6,c3]`:  what the session is doing now, the page's toolbar line (epic
   * `epic-engine` P35);  `--clear`:  nothing.
   * - `--items`:  what it's answering, each with its title from the doc (an item, a phase, a change mark) or the inbox
   *   (a comment's first words);  an id that's neither is refused
   */
  private status(file: string, args: string[], flags: Flags): void {
    const path = ReviewInbox.pathFor(file)
    if (flags.clear) {
      ReviewInbox.update(path, (box) => box.setDoing(null))
      return this.owner.print("doing:  nothing")
    }
    const text = this.owner.need(args[0], 'what it\'s doing ("Responding", "Building P35")')
    const ids =
      stringFlag(flags.items)
        ?.split(/[\s,]+/)
        .filter(Boolean) ?? []
    const plan = ids.length ? this.owner.read(file) : undefined
    const comments = ReviewInbox.read(path).comments
    const items = ids.map((given): DoingItem => {
      const id = ReviewInbox.toItemId(given)
      const comment = CommentList.isCommentId(id) ? comments[id] : undefined
      if (comment) return { id, title: firstWords(comment.text) }
      const facts = plan!.describeItem(id)
      if (!facts) throw new PlanDocError(`status --items:  no item ${given.toUpperCase()}`)
      return { id, title: facts.title }
    })
    ReviewInbox.update(path, (box) => box.setDoing({ text, items }))
    this.owner.print(
      `doing:  ${text}${items.length ? ` (${items.map((item) => item.id.toUpperCase()).join(", ")})` : ""}`
    )
  }

  /**
   * The inbox's key for what `inbox working` was given:  a comment's or an item's id, or a PHASE as people name one
   * (`P20`, its id `p-one-repo`, its name;  epic `epic-engine` I147) as its stable id, which `<epic-phase>` reads.
   * - throws for a phase the doc hasn't (`PlanDoc.phasePlace()`)
   */
  private workingKey(file: string, given: string): string {
    const key = ReviewInbox.toItemId(given)
    if (!PHASE_REF.test(key)) return key
    const plan = this.owner.read(file)
    return plan.phase(plan.phasePlace(key)).id
  }

  /**
   * Item (or comment) `id` on epic page `file` worked on (`on`) or not.
   * - `took`:  its mark was TAKEN (`ReviewInbox.takeMark()`, epic `epic-engine` I190), working or not:
   *   a status card written for it (`epic update <name>#<id> done`) says Claude has it
   */
  setWorking(file: string, id: string, on: boolean, { took = false }: { took?: boolean } = {}): void {
    const key = ReviewInbox.toItemId(id)
    ReviewInbox.update(ReviewInbox.pathFor(file), (box) => {
      if (CommentList.isCommentId(key)) box.commentList.setWorking(key, on)
      else {
        if (took) box.takeMark(key)
        const mark = box.marks[key]
        // his own immediate ask (Add Details ...) being answered, or just an agent on the item (I295)
        const asked = !!mark && ReviewInbox.isImmediate(mark)
        box.setWorking(key, on ? workOf(mark) : null, undefined, { asked })
      }
      box.touchListening()
    })
  }

  /**
   * Items `ids` on epic page `file` closed (done, canceled, decided):  nobody works on them any more, so their working
   * flags go (epic `epic-engine` I280:  a flag left on kept an item's button turning for days).
   * - writes only when one of them had a flag;  NEVER throws (best effort beside the edit that closed them)
   */
  stopWorking(file: string, ids: readonly string[]): void {
    try {
      const keys = ids.map((id) => ReviewInbox.toItemId(id))
      const path = ReviewInbox.pathFor(file)
      if (!keys.some((key) => key in ReviewInbox.read(path).working)) return
      ReviewInbox.update(path, (box) => {
        for (const key of keys) box.setWorking(key, null)
      })
    } catch (error) {
      console.error(`epic:  couldn't take the working flags off ${ids.join(", ")}:  ${(error as Error).message}`)
    }
  }

  ////////////////
  // ## Printing
  ////////////////

  /**
   * The doc's review inbox, for a reply or (`json`) a script.
   * - marks grouped by action (`ACTIONS`' order), oldest first, each with its item's title and whether it's sent
   *   (`sent: false`:  newer than the last "send to Claude";
   *   an immediate one, `details` or revisit `now`, counts as sent:  `unsentMarks`)
   * - an item gone from the doc since it was marked:  title `null`, "(no such item)"
   * - a new item (`new1`, epic `airplane` P2):  `new todo:  <its title>`, its note and what it's about after it
   * - the comments waiting on the pages the epic owns (epic `epic-workflow` P13), by page, each `unsent` until the
   *   page's Send:  `guides` in the JSON (`GuideSends.waiting()`)
   */
  private print(name: string, plan: PlanReader, file: string, json: boolean): void {
    const path = ReviewInbox.pathFor(file)
    const inbox = ReviewInbox.read(path)
    const guides = new GuideSends(this.owner.files.root, name).waiting()
    const unsent = new Set(inbox.unsentMarks.map((mark) => mark.id))
    // a stage button's accept counting down (epic `epic-engine` I181):  neither sent nor unsent, till its time
    const held = new Set(inbox.heldMarks.map((mark) => mark.id))
    const unsentUrgency = new Set(inbox.unsentUrgency.map((entry) => entry.id))
    const marks = Object.fromEntries(ACTIONS.map((action) => [action, [] as PrintedMark[]]))
    for (const mark of inbox.markList)
      marks[mark.action]?.push({
        ...mark,
        title: markTitle(plan, mark),
        sent: !unsent.has(mark.id) && !held.has(mark.id),
        ...(held.has(mark.id) && { held: true })
      })
    const report = {
      file: path,
      sent: inbox.sent,
      unsent: unsent.size,
      unsentComments: inbox.unsentComments.map((comment) => comment.id),
      marks,
      now: inbox.now,
      working: inbox.working,
      drafts: inbox.drafts,
      comments: inbox.commentList.waiting,
      urgency: inbox.urgencyList.map((entry) => ({ ...entry, sent: !unsentUrgency.has(entry.id) })),
      // `live:  false`:  its heartbeat stopped (`liveListener()`):  the session is gone, the page says nobody
      listening: inbox.listening && { ...inbox.listening, live: !!inbox.liveListener() },
      guides
    }
    if (json) return this.owner.print(JSON.stringify(report, null, 2))
    const lines = [
      `inbox:  ${relative(this.owner.files.content, path)}${existsSync(path) ? "" : "  (none:  no marks)"}`
    ]
    const { listening } = inbox
    lines.push(
      !listening
        ? "listening:  nobody (no Claude session is reviewing this doc)"
        : inbox.liveListener()
          ? `listening:  session ${listening.session}, since ${listening.since}`
          : `listening:  nobody (session ${listening.session} last seen ${listening.seen ?? listening.since}, over ${SRV.Heartbeat.STALE_MS / 1000}s ago:  gone without \`ignore\`)`
    )
    const unsentCount = unsent.size + unsentUrgency.size + inbox.unsentComments.length
    lines.push(`sent:  ${inbox.sent ?? "never"};  ${unsentCount} unsent`)
    for (const action of ACTIONS) {
      if (!marks[action].length) continue
      lines.push(`${action} (${marks[action].length}):`)
      for (const mark of marks[action]) {
        lines.push(
          `  - ${mark.id.toUpperCase()}  ${mark.kind ? `${mark.kind}:  ` : ""}${mark.title ?? "(no such item)"}${extra(mark)}`
        )
        const steps = doThisStepsOf(plan, mark)
        if (steps) lines.push(`      ${steps}`)
      }
    }
    const urgency = inbox.urgencyList
    if (urgency.length) lines.push(`urgency, from the id chips (${urgency.length}):`)
    for (const entry of urgency) {
      const item = plan.findItem(entry.id)
      const title = item ? PlanItem.titleOf(item) : "(no such item)"
      lines.push(
        `  - ${entry.id.toUpperCase()}  ${title}  · ${calmWords(entry.calm)}${unsentUrgency.has(entry.id) ? " · unsent" : ""}`
      )
    }
    if (inbox.now.length) lines.push(`now (${inbox.now.length}):`)
    for (const each of inbox.now)
      lines.push(`  - ${each.id.toUpperCase()}  ${each.action}${each.note ? `  "${each.note}"` : ""}  (${each.at})`)
    const working = Object.entries(inbox.working)
    if (working.length) lines.push(`working (${working.length}):`)
    for (const [id, { action, since }] of working) lines.push(`  - ${id.toUpperCase()}  ${action}  (since ${since})`)
    const drafts = Object.entries(inbox.drafts)
    if (drafts.length) lines.push(`drafts, still being written (${drafts.length}):`)
    for (const [id, { action, note, at }] of drafts)
      lines.push(`  - ${id.toUpperCase()}  ${action}  "${note.trim()}"  (${at})`)
    const comments = inbox.commentList.waiting
    const unsentComments = new Set(inbox.unsentComments.map((comment) => comment.id))
    if (comments.length) lines.push(`comments, waiting for an answer (${comments.length}):`)
    for (const comment of comments) lines.push(...commentLines(comment, "  ", unsentComments.has(comment.id)))
    if (guides.length) {
      const count = guides.reduce((total, guide) => total + guide.comments.length, 0)
      lines.push(`comments on the pages ${name} owns, waiting for an answer (${count}):`)
      for (const guide of guides) {
        lines.push(`  ${guide.page}  (sent ${guide.sent ?? "never"})`)
        for (const comment of guide.comments)
          lines.push(...commentLines(comment, "    ", guide.unsent.includes(comment.id)))
      }
    }
    this.owner.print(lines.join("\n"))

    /** A mark's own fields after its title:  the pick, a revisit's when and note, unsent. */
    function extra(mark: PrintedMark) {
      const parts: string[] = []
      // each of its sets' change (epic `epic-engine` I227):  its picks as people see them (`B2` in the 2nd set),
      // then the set's other changes (P50):  added, edited, removed, the flip
      for (const change of setPicksOf(mark)) {
        if (change.pick)
          parts.push(
            `picks ${pickedLetters(change.pick)
              .map((each) => setLetter(each, change.choices))
              .join(" ")}`
          )
        const words = OptionSets.markWords(change)
        if (words) parts.push(words)
      }
      if (mark.when) parts.push(mark.when)
      if (mark.result) parts.push(TEST_WORDS[mark.result])
      if (mark.note) parts.push(mark.action === "test" ? `comment "${mark.note}"` : `"${mark.note}"`)
      if (mark.shot) parts.push(`screenshot ${mark.shot}`)
      if (mark.outputs?.length) parts.push(`pasted output for step ${mark.outputs.map((each) => each.step).join(", ")}`)
      if (mark.near) parts.push(`about ${mark.near.toUpperCase()}`)
      if (mark.comments?.length) parts.push(`his comments ${upper(mark.comments)}`)
      if (mark.held) parts.push(`held:  goes at ${mark.at}, unless Owen calls it off`)
      else if (!mark.sent) parts.push("unsent")
      else if (ReviewInbox.isImmediate(mark)) parts.push("requested now")
      return parts.length ? `  · ${parts.join(" · ")}` : ""
    }
  }

  ////////////////
  // ## Waiting
  ////////////////

  /**
   * `inbox wait <name>`:  poll the inbox every second until there's work (`hasWork`),
   * TAKE it under the lock (`takeWork()`) and print it (`printWork()`).
   * - none by `timeout` (default 3300 seconds, 55 minutes;  a time with its unit too, `8h`:  `duration()`):  exit code
   *   2, and NOTHING printed (`--json` still prints its empty answer):  an ending with nothing to say is never a turn's
   *   worth of words (epic `epic-engine` T163)
   * - run in the FOREGROUND:  a Claude session takes the work the `📬` line names with `--timeout 5`;  an agent
   *   without the epic hub's wake (Codex) waits for the person's Send with it.  A Claude session never runs it in the
   *   background any more:  the epic hub listens for it (`InboxHub`)
   * - the poll reads without the lock (atomic writes:  never half a file);  only taking locks
   * - LISTENS while it waits, when nobody else does (epic `epic-friend` P11):  any agent's way to hear a Send, so the
   *   page says "Your Codex is listening" (`setListening()` with this process's pid:  gone the moment it ends);
   *   a session already listening (`watch`, Claude's poller) keeps the place
   * - the session's HEARTBEAT:  stamps `listening.seen` at the start and every 30s (`SRV.Heartbeat.keep()`)
   *   (`touchListening()`, one locked write), so a session killed mid-wait goes stale on the page (`liveListener()`)
   * - the epic's GUIDES too (epic `epic-workflow` P13, J27):  a Send on any page the epic owns (`SeeAlso.ownerOf()`)
   *   wakes it, its comments taken from the page's inbox (`GuideSends`), printed under the page they're on
   */
  private async waitForWork(name: string, file: string, flags: Flags): Promise<number | void> {
    const { timeout = "3300", json } = flags
    const path = ReviewInbox.pathFor(file)
    const seconds = timeoutOf(timeout)
    const guides = new GuideSends(this.owner.files.root, name)
    // where a revisit's note to talk over goes as a comment (I200):  the doc read once, only when one's handed over
    let plan: PlanDoc | undefined
    const asComment = (mark: { id: string }) => (plan ??= this.owner.read(file)).commentPlaceOf(mark.id)
    listen()
    // the session's beat, every 30s;  one that doesn't land (the inbox mid-write, unreadable) is tried again a second
    // later (`SRV.Heartbeat.keep()`):  three missed in a row went stale, and the page told Owen nobody was listening
    // (2026-10-25)
    const stopBeat = SRV.Heartbeat.keep(heartbeat, () => {})
    // Until there's work, looking every second;  gives up after `seconds`
    const found = await waitUntil(
      () => {
        let work = null as TakenWork | null
        if (peek(path).hasWork) ReviewInbox.update(path, (box) => (work = box.takeWork(undefined, asComment)))
        const sent = guides.take()
        return work || sent.length ? { work, sent } : undefined
      },
      { timeout: seconds, every: 1 }
    ).finally(stopBeat)
    if (found)
      return this.printWork(name, file, this.owner.read(file), found.work ?? NO_WORK, found.sent, Boolean(json))
    if (json) this.owner.print(JSON.stringify({ timeout: seconds, now: [], sent: null, guides: [] }))
    return 2

    /**
     * Listen on the inbox, as this process, when nobody does:  the session's id, else the agent's and the pid.
     * - best effort:  an inbox that can't be written now is waited on all the same
     */
    function listen(): void {
      try {
        if (peek(path).liveListener()) return
        const session = stringFlag(flags.session) ?? EpicHome.sessionId() ?? `${EpicHome.agentName()}-${process.pid}`
        ReviewInbox.update(path, (box) => box.liveListener() || box.setListening(session, undefined, process.pid))
      } catch (error) {
        if (!(error instanceof InboxError)) console.error("inbox wait:  can't say it's listening:", error)
      }
    }

    /** The inbox, or an empty one while it can't be read (hand-edited mid-poll):  the next poll tries again. */
    function peek(path: string): ReviewInbox {
      try {
        return ReviewInbox.read(path)
      } catch (error) {
        if (error instanceof InboxError) return new ReviewInbox()
        throw error
      }
    }

    /**
     * Stamp the listening session's heartbeat;  nobody listening:  no write at all.
     * - throws when the file can't be read or written (hand-edited mid-poll, or its lock held):  tried again
     */
    function heartbeat(): void {
      if (!ReviewInbox.read(path).listening) return
      ReviewInbox.update(path, (box) => box.touchListening())
    }
  }

  /**
   * Print the work `wait` took (`takeWork()`'s `{ now, sent, canceled }`), each mark with its item (`describeItem()`):
   * id, kind, status, title, the mark, the note, a pick's option card.
   * - a send's comments too (Send hands them over, Owen 2026-10-10):  where each is, its words, his latest reply
   * - an approve carrying his comments in its text (epic `epic-engine` I163):  "accepted, with comments to fold in:
   *   C4, C5", each comment under it, and how to fold them in (`--plan ... --accepted`) with no second Accept
   * - plain lines for Claude to read, then what to run next
   * - `guides`:  the sends taken from the epic's guides (P13), each page's comments under it, with the commands that
   *   answer them one at a time (`epic comments working` / `answer`)
   * - `json`:  `{ now, sent, canceled, guides }` with `item` (and `option`) on each mark;  `sent.comments` and each
   *   guide's `comments` as the inboxes have them
   */
  private printWork(
    name: string,
    file: string,
    plan: PlanReader,
    work: TakenWork,
    guides: GuideWork[],
    json: boolean
  ): void {
    // each picture in the person's words, by its label:  `IMG2:  <its file>` (epic `epic-engine` P75)
    const folder = dirname(file)
    const pictureLines = (words: string | undefined, indent: string) => picturesIn(words, folder, indent)
    const now = work.now.map((each) => withItem(each))
    const sent = work.sent && {
      at: work.sent.at,
      marks: work.sent.marks.map((mark) => withItem(mark)),
      urgency: (work.sent.urgency ?? []).map((entry) => withItem(entry)),
      comments: work.sent.comments ?? []
    }
    const canceled = (work.canceled ?? []).map((each) => withItem(each))
    if (json) return this.owner.print(JSON.stringify({ now, sent, canceled, guides }, null, 2))
    const lines: string[] = []
    if (canceled.length) {
      lines.push(
        `canceled (${canceled.length}):  the person said "nevermind":  stop each one's background agent (TaskStop), then ` +
          `\`epic inbox done ${name}#<id>\``
      )
      for (const each of canceled) lines.push(`  - ${line(each)}  (${each.action})`)
    }
    if (now.length) {
      lines.push(`now (${now.length}):  start a background agent for each;  \`epic inbox done ${name}#<id>\` after`)
      for (const each of now) {
        lines.push(`  - ${line(each)}`)
        if (each.action === "details")
          lines.push(
            "      Add Details:  clarify its text, as More Details (`--more`):  it REPLACES the unclear text (cards and " +
              "Owen's quoted words stay), so write it whole, a paragraph per change of context"
          )
        // the Manual tests section's Start testing (epic `epic-engine` P51):  the epic skill's "Start testing"
        else if (each.action === "prepare")
          lines.push(
            "      Start testing:  check the open tests you can, write out the rest (the epic skill's 7.3, " +
              `"Start testing");  \`epic inbox done ${name}#tests\` opens the first test on Owen's page`
          )
        else if (each.picked) lines.push(`      revisit now:  ${PlanItem.pickAsks(each.picked, each.note)}`)
        else lines.push(`      revisit now${each.note ? `:  "${each.note}"` : ""}`)
      }
    }
    if (sent) {
      const urgency = sent.urgency.length ? `, ${sent.urgency.length} urgency` : ""
      const comments = sent.comments.length ? `, ${plural(sent.comments.length, "comment")}` : ""
      lines.push(`sent ${sent.at} (${plural(sent.marks.length, "mark")}${urgency}${comments}):`)
      for (const action of ACTIONS) {
        const marks = sent.marks.filter((mark) => mark.action === action)
        if (!marks.length) continue
        lines.push(`  ${SENT_HEADINGS[action] ?? action} (${marks.length}):`)
        for (const mark of marks) {
          lines.push(`    - ${line(mark)}${mark.again ? "  (sent before)" : ""}`)
          // an issue's or a call's Do this (I232):  what the agent does, with or without a fix proposed
          const steps = doThisStepsOf(plan, mark)
          if (steps) lines.push(`        ${steps}`)
          // a revisit with a pick:  "pick B, but ...", one line
          if (mark.action === "revisit" && mark.picked)
            lines.push(`        ${PlanItem.pickAsks(mark.picked, mark.note)}`)
          else {
            // every set's picks, each letter as people see it (`B2 · <title>` in the 2nd set, epic `epic-engine` I227)
            if (mark.picked) lines.push(`        picks ${mark.picked}`)
            if (mark.result) lines.push(`        ${TEST_WORDS[mark.result]}`)
            // a test's note is Owen's COMMENT on it, with any result (it may still need work:  read every one)
            if (mark.note) lines.push(`        ${mark.action === "test" ? "comment" : "note"}:  "${mark.note}"`)
            lines.push(...pictureLines(mark.note, "        "))
            // a test answer's screenshot, or a note's one picture from before P75:  apart from its words
            if (mark.shot) lines.push(`        screenshot:  ${mark.shot}`)
          }
          // what a test's steps printed, pasted under each one's command (epic `epic-engine` T165):  his words too
          lines.push(...stepOutputLines(mark.outputs, "        "))
          // an Accept that kept his comments in its text (epic `epic-engine` I163):  fold them in, no second Accept
          if (mark.action === "approve" && mark.inlineComments?.length) {
            const ids = mark.inlineComments.map((comment) => comment.id)
            lines.push(`        accepted, with comments to fold in:  ${upper(ids)}`)
            for (const comment of mark.inlineComments) lines.push(...commentLines(comment, "          "))
          }
          // a revisit whose content is Owen's comments in its text (epic `epic-engine` I140):  they ARE his note
          else if (mark.inlineComments?.length) {
            lines.push(`        his comments in its text, the revisit's content (${mark.inlineComments.length}):`)
            for (const comment of mark.inlineComments) lines.push(...commentLines(comment, "          "))
          }
        }
      }
      if (sent.urgency.length) lines.push(`  urgency, from the id chips (${sent.urgency.length}):`)
      for (const entry of sent.urgency) lines.push(`    - ${line(entry)}  · ${calmWords(entry.calm)}`)
      if (sent.comments.length) lines.push(`  comments, to answer on their threads (${sent.comments.length}):`)
      for (const comment of sent.comments) {
        lines.push(...commentLines(comment, "    "), ...pictureLines(comment.text, "      "))
        // a revisit's note, made a comment as it was taken (I200):  answered on its thread, never in the chat
        if (comment.fromNote) lines.push(`      his revisit note on ${shown(comment.fromNote)}, made a comment`)
      }
      const talk = sent.marks.filter((mark) => mark.action === "revisit")
      const fold = sent.marks.filter((mark) => mark.action === "approve" && mark.inlineComments?.length)
      if (sent.marks.length || sent.urgency.length)
        lines.push(
          `next:  \`epic inbox apply ${name}\` (approve, pick, todo, a todo's next phase or drop, skip, new, ` +
            `test results, urgency)`
        )
      if (fold.length)
        lines.push(
          `then fold each accepted part's comments in, no second Accept:  a phase's plan with ` +
            `\`epic update ${name}#P<n> --plan "..." --accepted\`;  answer each comment ` +
            `(\`epic inbox done ${name}#<C id> --file <answer.html>\`);  only one against what he decided, or ` +
            `changing the scope a lot, becomes a Q item instead`
        )
      if (talk.length)
        lines.push(
          `then talk over ${talk.map((mark) => mark.id).join(", ")} in the chat;  \`epic inbox clear ${name}#<id>\` after each`
        )
      if (sent.comments.length)
        lines.push(
          `then each comment:  \`epic inbox working ${name}#<M id> on\`, answer it in the doc, ` +
            `then \`epic inbox done ${name}#<M id> --file <answer.html>\``
        )
    }
    if (guides.length) {
      const count = guides.reduce((total, guide) => total + guide.comments.length, 0)
      lines.push(`sent from the pages ${name} owns (${plural(count, "comment")}):`)
      for (const guide of guides) {
        lines.push(`  ${guide.page}  (sent ${guide.at}):`)
        for (const comment of guide.comments) lines.push(...commentLines(comment, "    "))
      }
      lines.push(
        "then each one, on its page:  `epic comments working <page>#<M id> on`, work it into the page (or say why " +
          "not), then `epic comments answer <page>#<M id> --file <answer.html> [--commit <sha>]`"
      )
    }
    // heard at once even when busy (epic `epic-engine` I286);  nothing to arm:  the epic hub listens (T163)
    lines.push(
      `busy with other work:  apply the quick marks and put a Noted card on each heavy one now ` +
        `(\`epic update ${name}#<id> noted "Queued:  after <what you're on>"\`), then go back to it;  ` +
        `nothing to arm:  the epic hub keeps listening for this session`
    )
    this.owner.print(lines.join("\n"))

    /**
     * `mark` (or a `now` request) with its item, upper-case id, a pick's option card (`option`, its top-level pick's),
     * and every set's picks in words (`picked`, `PlanReader.pickWords()`:  `B · <title>, B2 · <title>`).
     * - the cards of what holds them:  an item, a phase, a standing set (epic `epic-engine` I227)
     */
    function withItem<M extends { id: string; action?: string } & PickFields>(mark: M) {
      const item = mark.action === "new" ? newItemOf(mark as M & ListedMark) : plan.describeItem(mark.id)
      const option: OptionCard | null | undefined =
        mark.pick && item
          ? (plan.optionCardsOf(mark.id, mark.choices).find((card) => card.letter === mark.pick) ?? null)
          : undefined
      const picked = item ? plan.pickWords(mark.id, mark) : ""
      return {
        ...mark,
        id: mark.id.toUpperCase(),
        item,
        ...(option !== undefined && { option }),
        ...(picked && { picked })
      } as M & {
        item: typeof item
        option?: OptionCard | null
        picked?: string
      }
    }

    /** `Q7  question, open · <title>` */
    function line(mark: { id: string; item: ReturnType<PlanReader["describeItem"]> }) {
      if (!mark.item) return `${mark.id}  (no such item)`
      return `${mark.id}  ${mark.item.kind}, ${mark.item.status} · ${mark.item.title}`
    }
  }

  ////////////////
  // ## Taking marks
  ////////////////

  /**
   * `inbox apply <name> [ids...]`:  apply the SENT mechanical marks, all or those of `ids`, then clear them;
   * prints a line per item, and what it left.
   * - the marks (`PlanDoc.applyMark()`):
   *   - approve, pick, todo
   *   - a todo's `next` (queued into the next phase) and `drop` (canceled)
   *   - `skip` (the note box's x:  reviewed, nothing to do)
   *   - new
   *   - `test`, a test run's answers (epic `epic-engine` P4):  passed, failed, skip, not now;
   *     each failure's new issue listed after, for the session to tell Owen with its link
   *   - `accept`, `<epic-stage-button>` (epic `epic-engine` P29):  the page on to its next stage;  the
   *     session then writes the phases (after the Overview) or starts building (after the phases)
   *   - `defer`, a phase's Defer while the phases are agreed:  moved after the others, still to do
   *   - a change mark's (`ch3`, epic `epic-engine` P30):  `accept` makes it `accepted` (no orange, the chip stays),
   *     `reopen` reopens the question it names (the words stay orange)
   *   - and the sent urgency (an id chip clicked:  `PlanDoc.setCalm()`)
   *   - a Do this, Make Todo, todo's plane or Revisit on a CANCELED item reopens it first (`reopensCanceled()`, epic
   *     `epic-engine` I359):  its line says `reopened;  ...`, a left Revisit's too
   * - a dry run on a parsed copy first:  the doc is written (`edit()`, its lock) only when something applies
   * - marks cleared under the inbox's lock, only while still the ones applied (`clearApplied()`, `clearUrgency()`);
   *   marks of items gone from the doc are dropped too
   * - `ids` without a sent mark:  named, left alone (unsent marks wait for Owen's send)
   * - instant marks due (`isInstantDue()`:  a ✓ or x with nothing for Claude past its grace, a Read) are applied sent or
   *   not:  the page server applies them by itself (`InstantMarks`), and this takes any it couldn't
   * - `--all` (`run()`):  every mark sent first, as Send does, then applied
   *   (epic `airplane`, Q3:  the landing takes what Owen marked on the plane, sent or not)
   */
  private async apply(name: string, file: string, ids: string[]): Promise<void> {
    const path = ReviewInbox.pathFor(file)
    const want = ids.length ? new Set(ids.map(ReviewInbox.toItemId)) : null
    const inbox = ReviewInbox.read(path)
    // the instant ones too, sent or not:  the page server applies them, unless it wasn't running (epic `epic-engine` I304)
    const sent = inbox.sentMarks
    const instant = inbox.markList.filter(
      (mark) => isInstantDue(mark.id, mark) && !sent.some((each) => each.id === mark.id)
    )
    const marks = [...sent, ...instant].filter((mark) => !want || want.has(mark.id))
    const urgency = inbox.sentUrgency.filter((entry) => !want || want.has(entry.id))
    const dry = this.owner.read(file)
    const planned: Applied[] = marks.map((mark) => ({ mark, ...dry.applyMark(mark) }))
    const plannedUrgency = urgency.map((entry) => urgencyOn(dry, entry))
    const changes = planned.some((each) => each.applied || each.reopened) || plannedUrgency.some((each) => each.changed)
    const { results, calmed } = changes
      ? await this.owner.edit(file, (plan) => ({
          results: marks.map((mark): Applied => ({ mark, ...plan.applyMark(mark) })),
          calmed: urgency.map((entry) => urgencyOn(plan, entry))
        }))
      : { results: planned, calmed: plannedUrgency }
    const cleared = results.filter((each) => each.applied || each.gone).map((each) => each.mark)
    ReviewInbox.update(path, (box) => {
      box.clearApplied(cleared)
      box.clearUrgency(calmed.map((each) => each.entry))
      box.touchListening()
    })
    // a phase removed (T169):  the comments on it go too, and links' words follow the phases after it
    // (`links-agree`, T170);  after its marks are cleared, so they aren't reported as on a gone id
    if (results.some((each) => each.applied && each.mark.action === REMOVE_PHASE))
      for (const note of (await this.owner.files.migrate(file, { only: ["links-agree"] })).notes) this.owner.warn(note)
    const lines: string[] = []
    for (const each of results) if (each.applied) lines.push(`${each.mark.id.toUpperCase()}  ${each.did}`)
    for (const each of calmed) lines.push(`${each.entry.id.toUpperCase()}  ${each.did}`)
    const filed = results.flatMap((each) =>
      each.applied && each.filed ? [{ test: each.mark.id, issue: each.filed }] : []
    )
    if (filed.length)
      lines.push(
        `failed tests (${filed.length}):  tell the person one line each, the issue's link ` +
          `(\`epic pages link ${file} --hash <issue> --review\`):`
      )
    for (const { test, issue } of filed) lines.push(`  ${test.toUpperCase()} -> ${issue.toUpperCase()}`)
    const left = results.filter((result) => !result.applied)
    if (left.length) lines.push("left:")
    for (const each of left)
      if (!each.applied)
        lines.push(
          `  ${each.mark.id.toUpperCase()}  ${each.mark.action}:  ${each.reopened ? "reopened;  " : ""}${each.left}`
        )
    for (const id of want ?? [])
      if (!marks.some((mark) => mark.id === id) && !urgency.some((entry) => entry.id === id))
        lines.push(`  ${id.toUpperCase()}:  no sent mark`)
    this.owner.print(lines.length ? lines.join("\n") : `nothing to apply:  no sent marks (\`epic inbox ${name}\`)`)
  }

  /**
   * `done` / `clear` items `ids`:  their marks go, and their `working` too.
   * - `done` keeps a mark Owen changed while the agent worked (`finishMarks()`);  `clear` drops it
   * - a mark leaving with Owen's note in it:  the note is kept IN the item first, as his own reply card
   *   (`PlanDoc.keepNote()`, epic `windows-and-review` P1):  what he wrote is never lost from the page
   *   - a revisit's note to talk over (`ReviewInbox.isNoteToTalkOver()`) no `wait` made a comment yet (`/airplane
   *     land` lists marks without taking them):  a comment on the item instead, answered (talked over in the chat),
   *     as `wait` makes one (epic `epic-engine` I200)
   * - a request taken care of is recorded as handled that way
   *   (`review-as`;  the page's buttons clear, the chip shows the result):
   *   - an immediate one (Do Now:  Add Details, revisit now) as `now`
   *   - a revisit talked over as `revisit`
   * - a mark leaving with Owen's PICK on it ("pick B, but ..."):
   *   the pick is kept too, as that card set's `chosen`, with its line (`PlanDoc.keepPick()`)
   *   - unless the set has a `chosen` already (a `decide --option` after the talk)
   *   - once Owen picked, the card shows Chosen (Owen, 2026-10-10, epic `airplane` P8)
   */
  private async finish(file: string, what: "done" | "clear", given: string[], flags: Flags = {}): Promise<void> {
    if (!given.length) throw new PlanDocError(`${what} which items?  ids`)
    const comments = given.map(ReviewInbox.toItemId).filter(CommentList.isCommentId)
    if (comments.length) await this.finishComments(file, what, comments, flags)
    const ids = given.filter((id) => !CommentList.isCommentId(ReviewInbox.toItemId(id)))
    if (!ids.length) return
    // before the inbox changes:  a note it drops must land in the doc, which an old-markup doc refuses
    this.owner.files.requireNewMarkup(file)
    const path = ReviewInbox.pathFor(file)
    const keys = ids.map(ReviewInbox.toItemId)
    let had: string[] = []
    let kept: string[] = []
    let notes: { id: string; mark: KeptNote }[] = []
    // a revisit's note to talk over that no `wait` made a comment (`/airplane land`):  made one now (I200)
    const made: string[] = []
    let plan: PlanDoc | undefined
    let handled: { id: string; as: "now" | "revisit" }[] = []
    let picks: { id: string; pick: string; choices?: number }[] = []
    ReviewInbox.update(path, (box) => {
      const before = { ...box.marks }
      if (what === "done") ({ had, kept } = box.finishMarks(keys))
      else had = box.clearMarks(keys)
      // a new item's note is its text, not a note on anything in the doc:  never kept as a reply
      notes = had
        .filter((id) => before[id]?.note && before[id]?.action !== "new")
        .map((id) => ({ id, mark: before[id] as KeptNote }))
      // a note to talk over becomes a comment, answered:  it was talked over in the chat (I200)
      notes = notes.filter(({ id }) => {
        const mark = before[id]!
        const place = ReviewInbox.isNoteToTalkOver(mark) ? (plan ??= this.owner.read(file)).commentPlaceOf(id) : null
        if (!place) return true
        const comment = box.commentFromNote(mark, place)
        box.commentList.answer(comment, "")
        made.push(comment)
        return false
      })
      // the note Claude took, where Owen marked the item again meanwhile (I190):  kept in the doc too, as it's answered
      for (const id of kept) {
        const taken = box.taken[id]
        if (taken?.note && taken.at !== box.marks[id]?.at) notes.push({ id, mark: taken as KeptNote })
        delete box.taken[id]
      }
      handled = had.flatMap((id): { id: string; as: "now" | "revisit" }[] => {
        const mark = before[id]
        if (mark && ReviewInbox.isImmediate(mark)) return [{ id, as: "now" }]
        return mark?.action === "revisit" ? [{ id, as: "revisit" }] : []
      })
      // a pick riding on the mark ("pick B, but ..."):  Owen chose it, so it stays chosen on the page (P8);
      // each set's (I227)
      picks = had.flatMap((id) =>
        setPicksOf(before[id]).flatMap(({ pick, choices }) =>
          pick ? [{ id, pick, ...(choices !== undefined && { choices }) }] : []
        )
      )
      for (const id of keys) box.setWorking(id, null)
      // a request done before a `wait` took it (a session that saw it another way):  no longer queued either
      box.now = box.now.filter((each) => !keys.includes(each.id))
      box.touchListening()
    })
    if (notes.length || handled.length || picks.length)
      await this.owner.edit(file, (plan) => {
        for (const { id, mark } of notes) plan.keepNote(id, mark)
        for (const { id, as } of handled) {
          const item = plan.findItem(id)
          if (item) plan.reviewedAs(item, as)
        }
        for (const { id, ...pick } of picks) {
          const did = plan.keepPick(id, pick)
          if (did) plan.log(`${id.toUpperCase()} ${did}`)
        }
      })
    const none = keys.filter((id) => !had.includes(id) && !kept.includes(id))
    const label = what === "done" ? "done" : "cleared"
    const extras = [
      none.length ? `no mark:  ${upper(none)}` : "",
      kept.length ? `changed since, kept for the next send:  ${upper(kept)}` : "",
      notes.length ? `the person's note kept in the doc:  ${upper(notes.map(({ id }) => id))}` : "",
      made.length ? `the person's note made a comment:  ${upper(made)}` : ""
    ].filter(Boolean)
    this.owner.print(`${label}:  ${upper(keys)}${extras.length ? `  (${extras.join(";  ")})` : ""}`)
  }

  /**
   * `done` / `clear` comments `ids` (`C3`, `c3` or `cm3`;  epic `airplane` P11).
   * - `done`:  answered;  Owen's turn on the page's thread
   *   - `--file <html>`:  the answer, on the thread (its markup, as is);  none:  answered in the doc
   *   - `--commit <sha>`:  the commit it was built in (the thread's Done line shows it)
   * - `clear`:  gone from the inbox, the page's log saying so (`removedCommentLine()`, epic `epic-engine` I514:
   *   as every other way a comment leaves an epic page)
   * - throws when one isn't there, or the file can't be read
   * - SIDE EFFECT:  writes the inbox, under its lock;  `clear`:  then the page, under its own
   */
  private async finishComments(file: string, what: "done" | "clear", ids: string[], flags: Flags): Promise<void> {
    const reply = stringFlag(flags.file)
    const html = reply !== undefined ? readFileSync(resolve(reply), "utf8") : ""
    const commit = stringFlag(flags.commit)
    const cleared: { id: string; comment: Comment }[] = []
    ReviewInbox.update(ReviewInbox.pathFor(file), (box) => {
      for (const id of ids) {
        const comment = box.commentList.comment(id)
        if (what === "done") box.commentList.answer(id, html, new Date(), commit)
        else {
          box.commentList.clear(id)
          cleared.push({ id, comment })
        }
      }
      box.touchListening()
    })
    // after the inbox, under the page's own lock:  never both locks at once
    if (cleared.length)
      await this.owner.files.edit(file, (plan) => {
        const by = ThreadFacts.agentLabel(EpicHome.agentName())
        for (const { id, comment } of cleared)
          plan.log(removedCommentLine(id, comment, `cleared from the inbox by ${by}`))
      })
    this.owner.print(`comments ${what === "done" ? "answered" : "cleared"}:  ${upper(ids)}`)
  }
}

/****************
 * ### `GuideSends`
 * The pages an epic owns (`SeeAlso.ownedBy()`:  its details pages, the guides its See Also claims), and the comments
 * Owen sent from them (epic `epic-workflow` P13, J27):  how `inbox wait <name>` hears a guide's Send.
 * - the standing `feedback` epic (epic `epic-engine` T9):  every page no epic owns that holds comments
 *   (`PageInboxes.unowned()`), Epic UI's pages too, besides its own `details/` pages
 * - the pages are found again every `GUIDES_FOUND_MS`, so a guide linked mid-wait is heard
 * - each page's inbox read without its lock (atomic writes);  only taking a send locks it (`GuideInbox.takeSent()`)
 * - the session's monitor (`InboxMonitor`) peeks with it too (`hasNewSend`), and never takes;
 *   its poller watches `files` for a change
 ****************/
export class GuideSends {
  /** the checkout's root */
  readonly root: string
  /** the epic's name */
  readonly name: string
  /** the docs pages' inbox files:  where page paths' inboxes are (Epic UI's too), and the unowned pages */
  private readonly inboxes: PageInboxes
  /**
   * the pages it owns, as page paths (from the epic folder, or Epic UI's as served, `components/epics/...`), as
   * last found
   */
  private pages: string[] = []
  /** when they were found, ms */
  private foundAt = -Infinity

  constructor(root: string, name: string) {
    this.root = root
    this.name = name
    this.inboxes = new PageInboxes({ root })
  }

  /** Take every send not taken yet from the epic's pages:  each page with its comments;  `[]` for none. */
  take(): GuideWork[] {
    return this.owned().flatMap((page): GuideWork[] => {
      const file = this.inboxOf(page)
      if (!this.peek(file)?.hasNewSend) return []
      const taken = GuideInbox.update(file, (_comments, inbox) => inbox.takeSent())
      return taken ? [{ page, ...taken }] : []
    })
  }

  /** Whether one of the epic's pages holds a send not taken yet:  what `take()` would find.  Takes nothing. */
  get hasNewSend(): boolean {
    return this.owned().some((page) => Boolean(this.peek(this.inboxOf(page))?.hasNewSend))
  }

  /**
   * The sends not taken yet on the epic's pages, as one string, `<page>@<sent>` each;  `""` for none.
   * - names the batch the session's poller announces (`InboxMonitor`'s `batch`):  a newer Send is a new batch
   */
  get newSends(): string {
    return this.owned()
      .flatMap((page) => {
        const inbox = this.peek(this.inboxOf(page))
        return inbox?.hasNewSend ? [`${page}@${inbox.sent}`] : []
      })
      .join(" ")
  }

  /**
   * The inbox files of the epic's pages, existing or not yet:  what the session's monitor watches for a Send
   * (`InboxMonitor.check()`).
   */
  get files(): string[] {
    return this.owned().map((page) => this.inboxOf(page))
  }

  /** The comments waiting on the epic's pages, by page:  when last sent, and which a Send would hand over. */
  waiting(): GuideWaiting[] {
    return this.owned().flatMap((page): GuideWaiting[] => {
      const inbox = this.peek(this.inboxOf(page))
      const comments = inbox?.commentList.waiting ?? []
      if (!inbox || !comments.length) return []
      return [{ page, sent: inbox.sent, unsent: inbox.unsentComments.map((comment) => comment.id), comments }]
    })
  }

  /** The pages the epic owns, found again once `GUIDES_FOUND_MS` has passed. */
  private owned(): string[] {
    if (Date.now() - this.foundAt < GUIDES_FOUND_MS) return this.pages
    const owned = new SeeAlso(this.root).ownedBy(this.name)
    this.pages = this.name === FEEDBACK ? [...owned, ...this.inboxes.unowned()] : owned
    this.foundAt = Date.now()
    return this.pages
  }

  /** Page `page`'s inbox file:  in the epic folder, or Epic UI's (`PageInboxes.fileOf()`). */
  private inboxOf(page: string): string {
    return GuideInbox.fileFor(this.inboxes.fileOf(page))
  }

  /** The inbox in `file`;  `undefined` while it can't be read (hand-edited mid-poll):  the next poll tries again. */
  private peek(file: string): GuideInbox | undefined {
    try {
      return GuideInbox.read(file)
    } catch (error) {
      if (error instanceof CommentsError) return undefined
      throw error
    }
  }
}

/** A send `wait` took from one of the epic's pages:  the page (a page path), when, its comments. */
type GuideWork = { page: string } & GuideSend

/** The comments waiting on one of the epic's pages, as `inbox` prints them. */
type GuideWaiting = { page: string; sent: string | null; unsent: string[]; comments: IdentifiedComment[] }

/** How often `wait` finds the epic's pages again, ms:  reading every epic's links is the slow part. */
const GUIDES_FOUND_MS = 30_000

/** No work in the review inbox:  `wait` woke for a guide's send alone. */
const NO_WORK: TakenWork = { now: [], sent: null, canceled: [] }

/** A sent mark's heading in `wait`'s print, where its action alone doesn't say it. */
const SENT_HEADINGS: Partial<Record<string, string>> = {
  revisit: "revisit, to talk over",
  test: "test, the person's test run:  passed closes, failed files an issue, skip cancels, not now defers",
  next: "next, a todo for the next phase",
  drop: "drop, a todo dropped",
  skip: "skip, nothing to do",
  // Do this:  a phase's (epic `epic-engine` I181), a go-ahead;  an issue's or a call's (I232), worked in the item itself
  todo: "todo:  a question's or a test's makes a todo;  a phase's is Do this, a go-ahead to build it;  an issue's or a call's is Do this, worked in the item",
  // the kickoff box (epic `epic-engine` P75):  what the epic should do, typed on its page
  kickoff:
    "kickoff, what the epic should do, typed on its page:  `inbox apply` writes it as the Kickoff prompt;  then plan " +
    "from it (the epic skill's \"3. Plan\"), opening each picture's file"
}

/** A test answer's result in words, as `inbox` and `wait` print it. */
const TEST_WORDS: Record<string, string> = {
  passed: "passed",
  failed: "FAILED",
  skip: "skip:  no longer applies",
  notnow: "not now:  can't do it yet"
}

/**
 * A mark as `inbox` prints it:  with its item's title (`null` when the item's gone), and whether it's sent.
 * - `held`:  a stage accept counting down (epic `epic-engine` I181), neither sent nor unsent till its time
 */
type PrintedMark = Omit<ListedMark, "title"> & { title: string | null; sent: boolean; held?: boolean }

/** A sent mark and what `PlanDoc.applyMark()` did with it. */
type Applied = { mark: ListedMark } & MarkResult

/** A sent urgency and what `urgencyOn()` did with it:  `changed` when the doc changed. */
type UrgencyApplied = { entry: ListedUrgency; did: string; changed: boolean }

/**
 * Apply sent urgency `entry` to `plan` (`PlanDoc.setCalm()`), logged.
 * - an item gone from the doc, or already so, changes nothing (its entry is cleared all the same)
 */
function urgencyOn(plan: PlanDoc, entry: ListedUrgency): UrgencyApplied {
  if (!plan.findItem(entry.id)) return { entry, did: "no such item:  urgency dropped", changed: false }
  const did = plan.setCalm(entry.id, entry.calm)
  if (!did) return { entry, did: `${calmWords(entry.calm)} already`, changed: false }
  plan.log(`${entry.id.toUpperCase()} ${did} ${AuthorWords.fromChip(plan.person)}`)
  return { entry, did: `marked ${did}`, changed: true }
}

/**
 * A mark's title, as `inbox` prints it:  its item's (or phase's, Overview sub-section's, summary's:
 * `describeItem()`);  a new item's `new todo:  <title>`;  `null` when the item's gone.
 */
function markTitle(plan: PlanReader, mark: ListedMark): string | null {
  if (mark.action === "new") return mark.title ?? null
  const item = plan.findItem(mark.id)
  return item ? PlanItem.titleOf(item) : (plan.describeItem(mark.id)?.title ?? null)
}

/** A new item's mark (`new1`), described as an item is (`describeItem()`):  kind `new todo`, not made yet. */
function newItemOf(mark: ListedMark): ItemDescription {
  return { id: mark.id.toUpperCase(), kind: `new ${mark.kind}`, status: "not made yet", title: mark.title ?? "" }
}

/** What the agent does with `mark`, when it's an issue's or a call's Do this (I232);  else `undefined`. */
function doThisStepsOf(plan: PlanReader, mark: { id: string; action: string }): string | undefined {
  const item = mark.action === "todo" ? plan.findItem(mark.id) : null
  return item && CALM_ID.test(item.id) ? plan.doThisSteps(item) : undefined
}

/** `not urgent` (calm) / `urgent`. */
function calmWords(calm: boolean): string {
  return calm ? "not urgent" : "urgent"
}

/** What names a phase, not an item or a comment:  `p20`, a stable id `p-one-repo`. */
const PHASE_REF = /^p(\d+|-[a-z0-9-]+)$/

/** What an agent works on for a mark:  a revisit's answer, Start testing's preparing (P51), else details. */
function workOf(mark: { action: string } | undefined): "revisit" | "details" | "prepare" {
  if (mark?.action === "revisit" || mark?.action === "prepare") return mark.action
  return "details"
}

/**
 * A line per picture in the person's words (epic `epic-engine` P75):  `IMG2:  <its file>`, so "IMG2" in the words
 * points at a file the session can open.
 * - `folder`:  the page's folder, which the words' paths start from;  a root path (`/guides/...`) stays as it is
 */
function picturesIn(words: string | undefined, folder: string, indent: string): string[] {
  return Pictures.picturesOf(words ?? "").map(
    (picture) =>
      `${indent}${picture.label}:  ${picture.path.startsWith("/") ? picture.path : join(folder, picture.path)}`
  )
}

/**
 * Comment `comment`'s lines, as `inbox` and `wait` print it, each starting `indent`:
 * its id, where it is, the quote, the person's words and when;  then their latest reply on the thread, the work now.
 * - `unsent`:  says so, waiting for Send
 */
function commentLines(comment: IdentifiedComment, indent: string, unsent = false): string[] {
  const quote = comment.quote ? `  quoting "${comment.quote.slice(0, 60)}"` : ""
  // whose it is, and whose agent took it (epic `epic-friend` P9):  everyone's are listed, each person's agent answers theirs
  const by = comment.by ? `  · ${comment.by}'s` : ""
  const { claim } = comment
  const taken = claim && comment.working ? `  · taken by ${claim.by}'s ${ThreadFacts.agentLabel(claim.agent)}` : ""
  const lines = [
    `${indent}- ${CommentList.label(comment.id)}  on ${comment.anchor} (${comment.kind})${quote}  ` +
      `"${comment.text.slice(0, 120)}"  (${comment.at})${by}${taken}${unsent ? "  · unsent" : ""}`
  ]
  const reply = ThreadFacts.lastPersonReply(comment)
  if (reply?.text) lines.push(`${indent}  ${reply.by} replied:  "${reply.text.slice(0, 160)}"  (${reply.at})`)
  return lines
}

/**
 * What a test's steps printed (`outputs`, epic `epic-engine` T165), as `wait` hands them over:  a line per step, then
 * the person's paste, indented, word for word;  none:  `[]`.
 */
function stepOutputLines(outputs: readonly StepOutput[] | undefined, indent: string): string[] {
  const lines: string[] = []
  for (const output of outputs ?? []) {
    lines.push(`${indent}step ${output.step} printed (pasted by the person):`)
    for (const line of output.text.split("\n")) lines.push(`${indent}  | ${line}`)
  }
  return lines
}

/** `count` `noun`s:  `1 mark`, `2 marks`. */
function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`
}

/** `["q7", "i2", "c3"]` -> `Q7, I2, C3` */
function upper(ids: string[]): string {
  return ids.map(shown).join(", ")
}

/** An item's id as the person reads it:  `q7` -> `Q7`;  a comment's, `C3` (`cm3`, `c3`:  `CommentList.label()`). */
function shown(id: string): string {
  return CommentList.isCommentId(id) ? CommentList.label(id) : id.toUpperCase()
}

/** A comment's first words, for a line:  at most `FIRST_WORDS` characters, its white space as one space. */
function firstWords(text: string): string {
  const words = text.replace(/\s+/g, " ").trim()
  return words.length > FIRST_WORDS ? `${words.slice(0, FIRST_WORDS - 1).trimEnd()}…` : words
}

/** How long a comment's first words run (`firstWords()`). */
const FIRST_WORDS = 60

/**
 * `inbox wait`'s `--timeout`, in seconds:  seconds, or a time with its unit (`duration()`:  `8h`, `30m`).
 * - throws `PlanDocError` for one it can't read, or none at all (`0`)
 */
function timeoutOf(timeout: string | true): number {
  try {
    const seconds = duration(String(timeout)) / 1000
    if (seconds > 0) return seconds
  } catch (error) {
    if (!(error instanceof EpicCommandError)) throw error
  }
  throw new PlanDocError(`--timeout:  seconds (3300) or a time with its unit (8h, 30m), not '${timeout}'`)
}

/** A phase's "Remove this phase" mark (epic `epic-engine` T169):  `apply` runs `links-agree` after one (T170). */
const REMOVE_PHASE: string = "remove"
