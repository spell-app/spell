import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, test } from "vite-plus/test"

import { Markup } from "spell/epic/markup"
import { PhaseIds } from "spell/epic/phases"

import { PlanDocError, type PlanMark } from "spell/epic/tool/planDoc.types"

import { EpicTests } from "spell/epic/tool/EpicTests"
import { ItemPicker } from "spell/epic/tool/ItemPicker"
import { PlanCommits } from "spell/epic/tool/PlanCommits"
import { PlanDoc } from "spell/epic/tool/PlanDoc"
import { PlanItem } from "spell/epic/tool/PlanItem"
import { PlanMarkup } from "spell/epic/tool/PlanMarkup"
import { PlanTime } from "spell/epic/tool/PlanTime"

/**
 * The epic pages these tests read, tracked beside them (`fixtures/`):  `epic-plan.html`, a new doc in `<epic-*>` markup
 * (the tool's template, filled in).
 */
const FIXTURES = fileURLToPath(new URL("fixtures", import.meta.url))

/** When the tests' edits happen:  local 2026-10-01 09:05. */
const NOW = new Date(2026, 9, 1, 9, 5)

/** Who is at the keyboard in these tests (`PlanDocOptions.person`):  the name on what they write. */
const PERSON = "Owen"

/** A fresh epic page in `<epic-*>` markup, its person `PERSON`. */
function freshPlan(now = NOW, person = PERSON) {
  return PlanDoc.parse(readFileSync(join(FIXTURES, "epic-plan.html"), "utf8"), now, { person })
}

/** Element `id` of `plan`;  `p3`, a phase by its number (its id is stable, made from its name:  `PhaseIds`). */
function el(plan: PlanDoc, id: string) {
  return plan.document.getElementById(PhaseIds.landing(plan.document, id))!
}

/**
 * Item `id`'s pick as its chosen set records it (I153):  `<chosen-on> · <chosen-note>`.
 * - "a status card" when the item has one:  a pick writes none since I153
 */
function pickLine(plan: PlanDoc, id: string): string {
  const item = el(plan, id)
  if (item.querySelector(":scope > epic-status")) return "a status card"
  const set = PlanItem.choiceSets(item).find((each) => each.hasAttribute("chosen"))
  return `${set?.getAttribute("chosen-on")} · ${set?.getAttribute("chosen-note")}`
}

/** The tags (or `field:name`) of `element`'s children, slotted ones left out. */
function kids(element: Element) {
  return Array.from(element.children)
    .filter((child) => !child.hasAttribute("slot"))
    .map((child) => (child.localName === "epic-field" ? `field:${child.getAttribute("name")}` : child.localName))
}

/** What `Markup.validate()` finds in `plan`, one line each:  none, after every edit. */
function problems(plan: PlanDoc) {
  return Markup.validate(plan.document).map((problem) => `${problem.where} ${problem.message}`)
}

////////////////
// ## The page
////////////////

describe("PlanDoc page", () => {
  test("reads the page's data:  title, phases, future, bedtime;  the template is valid markup", () => {
    const plan = freshPlan()
    expect([plan.title, plan.phases, plan.future, plan.bedtimeRun]).toEqual(["Demo Plan", [], false, null])
    expect(Array.from(plan.page.children, (child) => child.getAttribute("kind") ?? child.localName)).toEqual([
      "epic-overview",
      "phases",
      "questions",
      "judgements",
      "todos",
      "issues",
      "tests",
      "log"
    ])
    expect(problems(plan)).toEqual([])
    expect(plan.check()).toEqual([])
  })

  test("touch stamps updated;  the whole-doc pass writes recent-since:  a time sets it, null removes it", () => {
    const plan = PlanDoc.parse(freshPlan().toString(), NOW, { recentSince: "2026-10-03T21:14:02-04:00" })
    plan.touch()
    plan.updateStates()
    expect([plan.page.getAttribute("updated"), plan.page.getAttribute("recent-since")]).toEqual([
      "2026-10-01",
      "2026-10-03T21:14:02-04:00"
    ])
    const kept = PlanDoc.parse(plan.toString(), NOW, { person: PERSON })
    kept.updateStates()
    expect(kept.page.getAttribute("recent-since")).toBe("2026-10-03T21:14:02-04:00")
    const none = PlanDoc.parse(plan.toString(), NOW, { recentSince: null })
    none.updateStates()
    expect(none.page.hasAttribute("recent-since")).toBe(false)
  })

  test("writes bare booleans, a lowercase doctype, attributes in the vocabulary's order, & escaped (I2)", () => {
    const plan = freshPlan()
    plan.addItem("decision", "A &lt; B & C")
    const html = plan.toString()
    expect(html.startsWith("<!doctype html>")).toBe(true)
    expect(html).toContain('<epic-item id="q1" title="A &amp;lt; B &amp; C" status="decided"')
    expect(html).toMatch(/ answered[ >]/)
    expect(PlanDoc.parse(html).items("question")[0]!.title).toBe("A &lt; B & C")
    // the document itself is left as it was
    expect(el(plan, "q1").getAttribute("title")).toBe("A &lt; B & C")
  })

  // epic `epic-engine` I126 (r33):  J91's title broke elemental-spell's readers
  test("a title naming markup, with quotes:  `<`, `>` and quotes escaped in the attribute, read back whole", () => {
    const plan = freshPlan()
    const title = `P10: a right click's menu is a <ui-menu direction="vertical"> at the pointer`
    const id = plan.addItem("judgement", title)
    const html = plan.toString()
    const tag = /<epic-item\b[^>]*>/.exec(html.slice(html.indexOf(`id="${id.toLowerCase()}"`) - 20))![0]
    expect(tag).toContain(
      'title="P10: a right click\'s menu is a &lt;ui-menu direction=&quot;vertical&quot;&gt; at the pointer"'
    )
    expect(tag).toMatch(/ status="open"/)
    expect(PlanDoc.parse(html).document.getElementById(id.toLowerCase())!.getAttribute("title")).toBe(title)
  })
})

////////////////
// ## Phases
////////////////

describe("PlanDoc phases", () => {
  test("adds <epic-phase>s in order, todo, the title without its id;  the older shape:  Goal, Files, Verify", () => {
    const plan = freshPlan()
    expect(plan.addPhase("Docs Workspace")).toBe(1)
    expect(plan.addPhase("Runtime + Index", { goal: "sidebar from headings" })).toBe(2)
    // each id stable, made from its name;  its number its place
    expect(plan.phases).toEqual([
      { n: 1, number: "1", id: "p-docs-workspace", name: "Docs Workspace", status: "todo", estimate: undefined },
      { n: 2, number: "2", id: "p-runtime-index", name: "Runtime + Index", status: "todo", estimate: undefined }
    ])
    expect(Markup.read(el(plan, "p2"))).toEqual({ id: "p-runtime-index", title: "Runtime + Index", status: "todo" })
    expect(kids(el(plan, "p2"))).toEqual(["field:goal", "field:files", "field:verify"])
    expect(el(plan, "p1").querySelector('[name="goal"]')!.textContent).toBe("TBD")
    expect(problems(plan)).toEqual([])
  })

  // Changes after Goal, next to the plan (epic `epic-engine` P45;  Owen, 2026-10-25)
  test("framed:  Symptom, Goal, Changes, then the details;  the goal optional", () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "notes get lost", changes: "saved as typed" })
    expect(kids(el(plan, "p1"))).toEqual(["field:symptom", "field:changes", "field:files", "field:verify"])
    plan.addPhase("Two", { symptom: "x", goal: "<ul><li>g</li></ul>" })
    expect(kids(el(plan, "p2"))).toEqual([
      "field:symptom",
      "field:goal",
      "field:changes",
      "field:files",
      "field:verify"
    ])
    expect(el(plan, "p2").querySelector('[name="changes"]')!.textContent).toBe("TBD")
  })

  test("phase-body:  each field in its place, replaced, removed with ''", () => {
    const plan = freshPlan()
    plan.addPhase("One", { goal: "g" })
    expect(plan.setPhaseFields(1, { changes: "c", symptom: "s" })).toEqual(["Symptom", "Changes"])
    expect(kids(el(plan, "p1"))).toEqual([
      "field:symptom",
      "field:goal",
      "field:changes",
      "field:files",
      "field:verify"
    ])
    plan.setPhaseFields(1, { symptom: "s2", goal: "" })
    expect(kids(el(plan, "p1"))).toEqual(["field:symptom", "field:changes", "field:files", "field:verify"])
    expect(el(plan, "p1").querySelector('[name="symptom"]')!.innerHTML).toBe("s2")
    expect(problems(plan)).toEqual([])
  })

  test("status:  set, logged;  a bad one throws;  done writes Done after the Goal, replacing an earlier one", () => {
    const plan = freshPlan()
    plan.addPhase("One", { goal: "<ul><li>a goal</li></ul>" })
    plan.setPhase(1, "active")
    expect(plan.activePhase).toBe("1")
    expect(el(plan, "p1").getAttribute("status")).toBe("active")
    const last = Array.from(plan.document.querySelectorAll("#log > epic-event")).at(-1)!
    expect([last.getAttribute("at"), last.textContent]).toEqual([PlanTime.isoMinutes(NOW), "P1 active"])
    expect(last.getAttribute("at")).toMatch(/^2026-10-01T09:05[+-]\d\d:\d\d$/)
    expect(() => plan.setPhase(1, "finished")).toThrow(PlanDocError)
    plan.setPhase(1, "done", { done: "<ul><li>built it</li></ul>" })
    expect(kids(el(plan, "p1"))).toEqual(["field:goal", "field:done", "field:files", "field:verify"])
    plan.setDone(1, "<ul><li>built it again</li></ul>")
    expect(el(plan, "p1").querySelectorAll('[name="done"]').length).toBe(1)
    expect(el(plan, "p1").querySelector('[name="done"]')!.textContent).toBe("built it again")
  })

  // epic `epic-engine` I127:  work time against clock time
  describe("span:  how long a phase ran by the clock", () => {
    /** A plan with two phases. */
    function twoPhases() {
      const plan = freshPlan()
      plan.addPhase("One")
      plan.addPhase("Two")
      return plan
    }

    /** A plan, its first phase gone active at `NOW`, four hours later. */
    function ranFourHours() {
      const plan = twoPhases()
      plan.setEstimate(1, "3-4h")
      plan.setPhase(1, "active")
      plan.now = new Date(NOW.getTime() + 4 * 60 * 60_000)
      return plan
    }

    test("done writes it beside `took`, waits included;  the Overview adds it", () => {
      const plan = ranFourHours()
      plan.setPhase(1, "done", { minutes: 34 })
      expect([plan.phase(1).getAttribute("took"), plan.phase(1).getAttribute("span")]).toEqual(["34m", "4h"])
      expect(plan.phases[0]!.span).toBe("4h")
      expect(plan.estimate).toContain(";  1 done took 34m / 4h, estimated 3h-4h")
    })

    test("no working time, or no start in the log:  no `span`", () => {
      const untimed = ranFourHours()
      untimed.setPhase(1, "done")
      expect(untimed.phase(1).hasAttribute("span")).toBe(false)
      const neverActive = twoPhases()
      neverActive.setPhase(1, "done", { minutes: 34 })
      expect(neverActive.phase(1).getAttribute("took")).toBe("34m")
      expect(neverActive.phase(1).hasAttribute("span")).toBe(false)
    })

    test("`setTook()` works it out again from the log, for a phase done before", () => {
      const plan = ranFourHours()
      plan.setPhase(1, "done")
      plan.setTook(1, 58)
      expect([plan.phase(1).getAttribute("took"), plan.phase(1).getAttribute("span")]).toEqual(["58m", "4h"])
    })

    test("some done phases without one:  the total says those apart, so `/` compares the same phases", () => {
      const plan = ranFourHours()
      plan.setPhase(1, "done", { minutes: 34 })
      plan.setEstimate(2, "1h")
      Markup.set<"epic-phase">(plan.phase(2), { status: "done", took: "10m" })
      plan.updateEstimate()
      expect(plan.estimate).toContain(";  2 done took 44m, estimated 4h-5h;  1 of them took 34m / 4h")
    })
  })

  // epic `epic-engine` I170:  green for 3 days after it's done, then grey
  test("done stamps `done-at`;  any other status removes it;  an older done phase takes its log's `P1 done`", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addPhase("Two")
    plan.setPhase(1, "done")
    expect(el(plan, "p1").getAttribute("done-at")).toBe(PlanTime.isoMinutes(NOW))
    plan.setPhase(1, "active")
    expect(el(plan, "p1").hasAttribute("done-at")).toBe(false)
    plan.setPhase(1, "done")
    plan.setPhase(2, "done")
    // a phase done before I170:  no `done-at`, its log line the record
    el(plan, "p2").removeAttribute("done-at")
    const said = Array.from(plan.document.querySelectorAll("#log > epic-event")).findLast(
      (event) => event.textContent === "P2 done"
    )!
    said.setAttribute("at", "2026-09-20T08:00+00:00")
    expect(plan.updateStates()).toBeGreaterThan(0)
    expect(el(plan, "p2").getAttribute("done-at")).toBe("2026-09-20T08:00+00:00")
    // no log line:  none, and nothing to change
    el(plan, "p2").removeAttribute("done-at")
    said.remove()
    expect(plan.updateDoneAt()).toBe(0)
    expect(el(plan, "p2").hasAttribute("done-at")).toBe(false)
  })

  // epic `epic-engine` I228 (atmosphere's r60):  a phase never built, crossed out
  test("dropped:  finished as done is, never next;  its why in place of Done, a phase it names linked;  logged", () => {
    const plan = freshPlan()
    plan.addPhase("One", { estimate: "1h" })
    plan.addPhase("Mail", { estimate: "2h" })
    plan.addPhase("Three", { estimate: "30m" })
    plan.addPhase("Mail Again", { estimate: "2h" })
    plan.setPhase(1, "done")
    plan.setDone(2, "<ul><li>Moved to P4</li></ul>")
    plan.setPhase(2, "dropped", { why: "<p>Moved to P4 · Mail Again (Owen, 2026-11-08).</p>" })
    const dropped = el(plan, "p2")
    expect([dropped.getAttribute("status"), dropped.getAttribute("done-at")]).toEqual([
      "dropped",
      PlanTime.isoMinutes(NOW)
    ])
    // the why in place of Done:  the stopgap Done field gone
    expect(dropped.querySelector('[name="done"]')).toBeNull()
    const why = dropped.querySelector('epic-field[name="dropped"]')!
    expect(why.innerHTML).toBe('<p>Moved to <a href="#p-mail-again">P4 · Mail Again</a> (Owen, 2026-11-08).</p>')
    const last = Array.from(plan.document.querySelectorAll("#log > epic-event")).at(-1)!
    expect(last.textContent).toBe("P2 dropped:  Moved to P4 · Mail Again (Owen, 2026-11-08).")
    // finished:  the next phase skips it, nor is it left in the estimate
    expect(plan.summary().next?.number).toBe("3")
    expect(plan.overview.getAttribute("estimate")).toBe("5h 30m in all, 2h 30m left")
    expect(problems(plan)).toEqual([])
    expect(plan.check()).toEqual([])
    // a phase may move past it, and be inserted before it:  nothing was built under it
    expect(plan.movePhase(3, 2)).toBe(2)
    expect(PhaseIds.labelOf(dropped)).toBe("P3")
    expect(plan.makeRoomForPhase(2)).toBe(2)
    // but it never moves itself
    expect(() => plan.movePhase(3, 4)).toThrow(/P3 has started/)
    // back to to do:  its Dropped field goes
    plan.setPhase(3, "todo")
    expect(dropped.querySelector('[name="dropped"]')).toBeNull()
  })

  test("dropped:  a bare number naming no phase, or itself, stays as written;  no why, no field", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addPhase("Two")
    plan.setPhase(2, "dropped", { why: "<p>Not needed after P2, nor P9.</p>" })
    expect(el(plan, "p2").querySelector('[name="dropped"]')!.innerHTML).toBe("<p>Not needed after P2, nor P9.</p>")
    plan.setPhase(1, "dropped")
    expect(el(plan, "p1").querySelector('[name="dropped"]')).toBeNull()
    expect(Array.from(plan.document.querySelectorAll("#log > epic-event")).at(-1)!.textContent).toBe("P1 dropped")
  })

  test("estimates:  the phase's attribute, totalled in the Overview, what's left;  none without one", () => {
    const plan = freshPlan()
    const total = () => plan.overview.getAttribute("estimate")
    plan.addPhase("One", { estimate: "1h" })
    expect([plan.phases[0]!.estimate, total()]).toEqual(["1h", "1h in all, 1h left"])
    plan.addPhase("Two", { estimate: "30m-1h" })
    plan.addPhase("Three")
    expect(total()).toBe("1h 30m-2h in all, 1h 30m-2h left (P3 not estimated)")
    plan.setPhase(1, "done")
    expect(total()).toBe("1h 30m-2h in all, 30m-1h left (P3 not estimated)")
    plan.setEstimate(3, "15m")
    expect(total()).toBe("1h 45m-2h 15m in all, 45m-1h 15m left")
    expect(plan.summary().estimate).toBe("1h 45m-2h 15m in all, 45m-1h 15m left")
    expect(() => plan.setEstimate(9, "1h")).toThrow(PlanDocError)
    const bare = freshPlan()
    bare.addPhase("One")
    expect(bare.overview.hasAttribute("estimate")).toBe(false)
  })

  test("standing:  <epic-page standing> on and off, in the summary, logged", () => {
    const plan = freshPlan()
    expect([plan.standing, plan.summary().standing]).toEqual([false, false])
    plan.setStanding(true)
    expect([plan.standing, plan.summary().standing, plan.page.hasAttribute("standing")]).toEqual([true, true, true])
    plan.setStanding(false)
    expect(plan.page.hasAttribute("standing")).toBe(false)
    expect(problems(plan)).toEqual([])
  })

  test("a request files into its phase's Requests field, after Symptom;  filing it again replaces its block", () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "broken", changes: "fixed", goal: "<ul><li>works</li></ul>" })
    plan.addPhaseUpdate(1, "<p>widened</p>")
    const words =
      '<blockquote><p>the box covers the text</p></blockquote><img src="requests/r3/image-1.png" alt="r3, 1">'
    plan.addPhaseRequest(1, "r3", "🚧 python", words)
    plan.addPhaseRequest(1, "r4", "🚧 seo", "<blockquote><p>and the notch</p></blockquote>")
    plan.addPhaseRequest(1, "r3", "🚧 python", "<blockquote><p>the box, again</p></blockquote>")
    expect(kids(el(plan, "p1"))).toEqual([
      "field:symptom",
      "field:requests",
      "field:goal",
      "field:changes",
      "epic-update",
      "field:files",
      "field:verify"
    ])
    const blocks = Array.from(el(plan, "p1").querySelectorAll('epic-field[name="requests"] > epic-field'))
    expect(blocks.map((block) => [block.getAttribute("label"), block.textContent])).toEqual([
      ["r4 · 🚧 seo", "and the notch"],
      ["r3 · 🚧 python", "the box, again"]
    ])
    expect(problems(plan)).toEqual([])
  })

  test("--before inserts a phase:  the later to-do phases move down a NUMBER;  their ids and links stay", () => {
    const plan = freshPlan()
    for (const name of ["One", "Two", "Three", "Four"]) plan.addPhase(name)
    plan.setPhase(1, "done")
    plan.setPhase(2, "active")
    plan.addPhaseUpdate(4, "<p>four changed</p>")
    const item = plan.addItem("todo", "after four", { details: '<p>see <a href="#p-four">P4 · Four</a></p>' })
    Markup.set<"epic-item">(el(plan, item), { phase: "4" })
    plan.updateUpdates()
    expect(plan.addPhase("Inserted", { before: 3, estimate: "1h" })).toBe(3)
    expect(plan.phases.map((phase) => `${phase.n} ${phase.name} ${phase.status}`)).toEqual([
      "1 One done",
      "2 Two active",
      "3 Inserted todo",
      "4 Three todo",
      "5 Four todo"
    ])
    expect(plan.phaseElements.map((phase) => phase.id)).toEqual(["p-one", "p-two", "p-inserted", "p-three", "p-four"])
    expect(Markup.read(el(plan, "p3"))).toEqual({ id: "p-inserted", title: "Inserted", status: "todo", estimate: "1h" })
    // the update keeps the phase ACTIVE when it was written (P2, not moved), and moves with its phase, counted there
    const line = el(plan, "p5").querySelector(":scope > epic-update")!
    expect([line.textContent, line.getAttribute("phase")]).toEqual(["four changed", "2"])
    plan.updateStates()
    expect(plan.phaseElements.map((phase) => phase.getAttribute("to-see"))).toEqual([
      null,
      null,
      null,
      null,
      "up1@2026-10-01T09:05"
    ])
    const link = el(plan, item).querySelector('a[href^="#p"]')!
    expect([link.getAttribute("href"), link.textContent]).toEqual(["#p-four", "P5 · Four"])
    expect(el(plan, item).getAttribute("phase")).toBe("5")
    expect(problems(plan)).toEqual([])
  })

  // epic `epic-engine` I126 (r33):  every phase number whole;  P39's --after made P11.1
  test("--after 11:  the new P12, right after P11;  the later phases move down, links, items and text follow", () => {
    const plan = freshPlan()
    for (let n = 1; n <= 12; n++) plan.addPhase(`Phase ${n}`)
    plan.setPhase(11, "active")
    const item = plan.addItem("todo", "after twelve", {
      details: '<p>see <a href="#p-phase-12">P12 · Phase 12</a>, and P12 · Phase 12</p>'
    })
    Markup.set<"epic-item">(el(plan, item), { phase: "12" })
    expect(plan.phaseLabel(plan.addPhase("Notebook", { after: plan.phasePlace("P11") }))).toBe("P12")
    expect(plan.phaseLabel(plan.addPhase("Reassess", { after: plan.phasePlace("12") }))).toBe("P13")
    expect(plan.phases.slice(10).map((phase) => `P${phase.number} ${phase.name}`)).toEqual([
      "P11 Phase 11",
      "P12 Notebook",
      "P13 Reassess",
      "P14 Phase 12"
    ])
    expect(Markup.read(el(plan, "p-notebook"))).toEqual({ id: "p-notebook", title: "Notebook", status: "todo" })
    expect(el(plan, item).getAttribute("phase")).toBe("14")
    expect(el(plan, item).querySelector("p")!.textContent).toBe("see P14 · Phase 12, and P14 · Phase 12")
    // after the last:  last, nothing moves
    expect(plan.phaseLabel(plan.addPhase("Tail", { after: plan.phaseElements.length }))).toBe("P15")
    expect(() => plan.addPhase("X", { after: 1, before: 2 })).toThrow(/--before or --after, not both/)
    // a started phase after the place:  refused, nothing changed
    const before = plan.toString()
    expect(() => plan.addPhase("Early", { after: 10 })).toThrow(/P11 has started/)
    expect(plan.toString()).toBe(before)
    expect(problems(plan)).toEqual([])
  })

  // epic `epic-engine` I137:  debut's --after 17 left "goes to P18", "P17-P20" and "P20's" saying the old numbers
  test("--after and move:  bare P<n> in phases, items and Update blocks follow;  the log and another epic's stay", () => {
    const plan = freshPlan()
    for (let n = 1; n <= 5; n++)
      plan.addPhase(`Phase ${n}`, { plan: n < 5 ? `<p>before P${n + 1}</p>` : "<p>last</p>" })
    plan.addPhaseUpdate(5, "<p>P4 first</p>", { summary: "Waits for P4" })
    const item = plan.addItem("todo", "for P3's row", { details: "<p>P2-P5, P4's tint, ui-gaps P4, demo P3</p>" })
    plan
      .findSection("log")!
      .insertAdjacentHTML("beforeend", `<epic-event at="2026-10-01 09:05">queued for P4</epic-event>`)
    const field = (n: number) => el(plan, `p${n}`).querySelector('epic-field[name="plan"]')?.textContent
    plan.addPhase("Inserted", { after: 2 })
    expect([1, 2, 3, 4, 5, 6].map(field)).toEqual([
      "before P2",
      "before P4",
      undefined,
      "before P5",
      "before P6",
      "last"
    ])
    expect(el(plan, item).getAttribute("title")).toBe("for P4's row")
    expect(el(plan, item).querySelector("p")!.textContent).toBe("P2-P6, P5's tint, ui-gaps P4, demo P4")
    expect(el(plan, "p6").querySelector("epic-update")!.getAttribute("summary")).toBe("Waits for P5")
    expect(plan.findSection("log")!.textContent).toContain("queued for P4")
    // the last to place 3:  6 => 3, 3 => 4, 4 => 5, 5 => 6 in one pass
    plan.movePhase(6, 3)
    expect([1, 2, 3, 4, 5, 6].map(field)).toEqual([
      "before P2",
      "before P5",
      "last",
      undefined,
      "before P6",
      "before P3"
    ])
    expect(el(plan, item).getAttribute("title")).toBe("for P5's row")
    expect(el(plan, item).querySelector("p")!.textContent).toBe("P2-P3, P6's tint, ui-gaps P4, demo P5")
    expect(problems(plan)).toEqual([])
  })

  test("a started Doc Review:  the new phase goes just BEFORE it, the Doc Review moving down, to do again", () => {
    const plan = freshPlan()
    for (const name of ["Build", "Polish", "Doc Review"]) plan.addPhase(name)
    plan.setPhase(1, "done")
    plan.setPhase(2, "done")
    plan.setPhase(3, "active")
    const item = plan.addItem("todo", "for the docs", {
      details: '<p>see <a href="#p-doc-review">P3 · Doc Review</a></p>'
    })
    plan.addPhase("Notebook Page")
    plan.addPhase("Reassess")
    expect(plan.phases.map((phase) => `P${phase.number} ${phase.name} ${phase.status}`)).toEqual([
      "P1 Build done",
      "P2 Polish done",
      "P3 Notebook Page todo",
      "P4 Reassess todo",
      "P5 Doc Review todo"
    ])
    expect(el(plan, item).querySelector("a")!.textContent).toBe("P5 · Doc Review")
    const lines = Array.from(plan.document.querySelectorAll("#log > epic-event"), (event) => event.textContent)
    expect(lines).toContain("P3 Doc Review:  back to do (was active), after the new phase")
    expect(problems(plan)).toEqual([])
  })

  test("a Doc Review alone, or done:  the new phase goes in before it", () => {
    const plan = freshPlan()
    plan.addPhase("Doc Review")
    plan.setPhase(1, "done")
    expect(plan.phaseLabel(plan.addPhase("First"))).toBe("P1")
    expect(plan.phases.map((phase) => `P${phase.number} ${phase.name} ${phase.status}`)).toEqual([
      "P1 First todo",
      "P2 Doc Review todo"
    ])
  })

  test("an old decimal phase, made whole by the next edit's migration:  the Overview's total names the new numbers", () => {
    const plan = freshPlan()
    plan.addPhase("One", { estimate: "1h" })
    plan.addPhase("Late")
    plan.addPhase("Two")
    Markup.set<"epic-phase">(el(plan, "p-late"), { number: "1.1" })
    plan.updateEstimate()
    expect(plan.overview.getAttribute("estimate")).toBe("1h in all, 1h left (P1.1, P2 not estimated)")
    expect(plan.migrate()).toEqual(["whole-phase-numbers"])
    expect(plan.phases.map((phase) => `P${phase.number} ${phase.name}`)).toEqual(["P1 One", "P2 Late", "P3 Two"])
    expect(plan.overview.getAttribute("estimate")).toBe("1h in all, 1h left (P2, P3 not estimated)")
  })

  test("--before refuses a started phase, or one that isn't there, changing nothing", () => {
    const plan = freshPlan()
    for (const name of ["One", "Two"]) plan.addPhase(name)
    plan.setPhase(2, "active")
    const before = plan.toString()
    expect(() => plan.addPhase("X", { before: 1 })).toThrow(/P2 has started/)
    expect(() => plan.addPhase("X", { before: 3 })).toThrow(/no such phase \(1-2\)/)
    expect(() => plan.addPhase("X", { before: 0 })).toThrow(/no such phase/)
    expect(() => plan.addPhase("X", { before: 1.5 })).toThrow(PlanDocError)
    expect(plan.toString()).toBe(before)
  })

  test("parses hours, minutes and ranges", () => {
    expect(PlanTime.parseDuration("30m")).toEqual({ min: 30, max: 30 })
    expect(PlanTime.parseDuration("45 min")).toEqual({ min: 45, max: 45 })
    expect(PlanTime.parseDuration("~1.5h")).toEqual({ min: 90, max: 90 })
    expect(PlanTime.parseDuration("1h30m")).toEqual({ min: 90, max: 90 })
    expect(PlanTime.parseDuration("1-2h")).toEqual({ min: 60, max: 120 })
    expect(PlanTime.parseDuration("30m-1h")).toEqual({ min: 30, max: 60 })
    for (const bad of [undefined, "", "TBD", "a day", "2 hours-ish", "1h-2h-3h"])
      expect(PlanTime.parseDuration(bad)).toBeUndefined()
  })

  test("updated:  <epic-update at summary> blocks at the end of the phase's description (after Goal), kept when done", () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "s", changes: "c" })
    plan.addPhase("Two", { symptom: "s", changes: "c", goal: "<ul><li>g</li></ul>" })
    plan.setPhase(1, "active")
    plan.addPhaseUpdate(2, "<p>Make Todo dropped (Owen). The rest stays.</p>")
    plan.addPhaseUpdate(2, "split in two", { summary: "Split  P2 " })
    plan.setDone(2, "<ul><li>built</li></ul>")
    expect(kids(el(plan, "p2"))).toEqual([
      "field:symptom",
      "field:goal",
      "field:changes",
      "epic-update",
      "epic-update",
      "field:done",
      "field:files",
      "field:verify"
    ])
    const updates = Array.from(el(plan, "p2").querySelectorAll(":scope > epic-update"), (line) => Markup.read(line))
    expect(updates).toEqual([
      { at: "2026-10-01 09:05", phase: "1", summary: "Make Todo dropped (Owen)" },
      { at: "2026-10-01 09:05", phase: "1", summary: "Split P2" }
    ])
    plan.setPhase(2, "done")
    expect(el(plan, "p2").querySelectorAll(":scope > epic-update")).toHaveLength(2)
    expect(plan.document.querySelector("epic-event:last-of-type")).not.toBeNull()
    expect(problems(plan)).toEqual([])
  })

  test("marksSay (I159):  an answer's change is its marks alone;  --for, the ids named this pass, a file, no item", () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "s", changes: '<p><epic-change item="q1">the new words</epic-change></p>' })
    plan.addPhase("Two", { symptom: "s", changes: "c" })
    plan.updateStates()
    expect(el(plan, "p1").querySelector("epic-change")!.getAttribute("at")).toBe("2026-10-01 09:05")
    // `--for`:  every item given has a mark in the phase
    expect(plan.marksSay(1, "<p>anything</p>", ["q1"])).toEqual(["Q1"])
    expect(plan.marksSay(1, "<p>anything</p>", ["q1", "j2"])).toEqual([])
    expect(plan.marksSay(2, "<p>anything</p>", ["q1"])).toEqual([])
    // none given:  the ids the text names, marked this pass, no file named
    expect(plan.marksSay(1, "<p>Owen answered Q1:  the new words.</p>")).toEqual(["Q1"])
    expect(plan.marksSay(1, "<p>Q1 moved <code>src/tool/X.ts</code></p>")).toEqual([])
    expect(plan.marksSay(1, "<p>Q1 and a new question, Q2</p>")).toEqual([])
    expect(plan.marksSay(1, "<p>Split in two</p>")).toEqual([])
    const later = PlanDoc.parse(plan.toString(), new Date(2026, 9, 1, 10, 0))
    expect(later.marksSay(1, "<p>Owen answered Q1</p>")).toEqual([])
    expect(later.marksSay(1, "<p>Owen answered Q1</p>", ["q1"])).toEqual(["Q1"])
  })

  // epic `epic-engine` T100:  a comment folded into a phase is its marks alone too
  test('marksSay (T100):  a comment\'s marks (`item="c2"`) say it, by `--for c2` or the text naming C2', () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "s", changes: '<p><epic-change item="c2">the new words</epic-change></p>' })
    plan.updateStates()
    expect(plan.marksSay(1, "<p>anything</p>", ["c2"])).toEqual(["C2"])
    expect(plan.marksSay(1, "<p>Folded in Owen's comment C2.</p>")).toEqual(["C2"])
    expect(plan.marksSay(1, "<p>Folded in C2 and C3.</p>")).toEqual([])
  })

  // epic `epic-engine` I179 (Owen, 2026-10-29:  "If its 'accepting the update' I shouldn't have to do that if you are
  // doing what I said")
  test("Owen's own answer (I179):  an Update block carrying it out is written seen, out of `to-see`, logged", () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "s", changes: "c" })
    expect(plan.addItem("decision", "Glass")).toBe("q1")
    plan.addItem("question", "still open?")
    // names an answered question, by link or in its words:  seen at its own `at`, with the line
    expect(plan.addPhaseUpdate(1, '<p>Owen picked Glass (<a href="#q1">Q1</a>).</p>')).toBe(
      "P1:  Update block is Owen's own answer (Q1):  no Seen needed"
    )
    expect(plan.addPhaseUpdate(1, "<p>As his comment C3 asked</p>")).toBe(
      "P1:  Update block is Owen's own answer (C3):  no Seen needed"
    )
    // news for Owen:  no item, an open one too, a file, an estimate
    expect(plan.addPhaseUpdate(1, "<p>Split in two</p>")).toBe("")
    expect(plan.addPhaseUpdate(1, "<p>Q1, and a new question, Q2</p>")).toBe("")
    expect(plan.addPhaseUpdate(1, "<p>Q1:  moved to <code>src/tool/X.ts</code></p>")).toBe("")
    expect(plan.addPhaseUpdate(1, "<p>Q1:  the estimate goes to 6-8h</p>")).toBe("")
    // `--for`:  every item it's for answered, whatever the words name
    expect(plan.addPhaseUpdate(1, "<p>moved to <code>X.ts</code></p>", { forIds: ["q1"] })).toMatch(/\(Q1\)/)
    expect(plan.addPhaseUpdate(1, "<p>anything</p>", { forIds: ["q1", "q2"] })).toBe("")
    plan.updateStates()
    const updates = Array.from(plan.document.querySelectorAll("epic-update"))
    expect(updates.map((update) => [update.id, update.getAttribute("seen")])).toEqual([
      ["up1", "2026-10-01 09:05"],
      ["up2", "2026-10-01 09:05"],
      ["up3", null],
      ["up4", null],
      ["up5", null],
      ["up6", null],
      ["up7", "2026-10-01 09:05"],
      ["up8", null]
    ])
    expect(el(plan, "p1").getAttribute("to-see")).toBe(
      ["up3", "up4", "up5", "up6", "up8"].map((id) => `${id}@2026-10-01T09:05`).join(" ")
    )
    const said = Array.from(plan.document.querySelectorAll("#log > epic-event"), (event) => event.textContent)
    expect(said.filter((line) => line!.includes("Owen's own answer"))).toHaveLength(3)
    // a block written by hand, not through `updated`:  the write's pass stamps it, once
    const block = plan.document.createElement("epic-update")
    Markup.set<"epic-update">(block, { at: "2026-10-01 09:00", summary: "Q1 carried out" })
    Markup.place(el(plan, "p1"), block)
    expect(plan.updateUpdates()).toBeGreaterThan(0)
    expect(block.getAttribute("seen")).toBe("2026-10-01 09:00")
    expect(plan.updateUpdates()).toBe(0)
    expect(problems(plan)).toEqual([])
  })

  // epic `epic-engine` I168 (Owen, 2026-10-29:  "How do I clear these 'update' marks?")
  test("update blocks:  each given its id (`up1`);  each host's `to-see` lists the new ones, with their `at`", () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "s", changes: "c" })
    plan.addPhase("Two", { symptom: "s", changes: "c" })
    plan.addPhase("Three", { symptom: "s", changes: "c" })
    plan.setPhase(1, "active")
    plan.addPhaseUpdate(1, '<p>Kept <a id="anchor" href="#q1">small</a></p>')
    plan.addPhaseUpdate(3, "split in two")
    plan.addPhaseUpdate(3, "and again")
    // an older page's count goes:  `to-see` says what the pen counts now
    Markup.set<"epic-phase">(el(plan, "p2"), { changes: 4 })
    plan.updateStates()
    const toSee = () => plan.phaseElements.map((phase) => phase.getAttribute("to-see"))
    expect(Array.from(plan.document.querySelectorAll("epic-update"), (update) => update.id)).toEqual([
      "up1",
      "up2",
      "up3"
    ])
    expect(toSee()).toEqual(["up1@2026-10-01T09:05", null, "up2@2026-10-01T09:05 up3@2026-10-01T09:05"])
    expect(plan.phaseElements.map((phase) => phase.getAttribute("changes"))).toEqual([null, null, null])
    expect(plan.document.querySelectorAll("#anchor")).toHaveLength(1)
    expect(problems(plan)).toEqual([])
    // the same again:  nothing to change;  a phase done keeps its updates (the element hides its pen)
    expect(plan.updateUpdates()).toBe(0)
    plan.setPhase(1, "done")
    plan.updateStates()
    expect(toSee()[0]).toBe("up1@2026-10-01T09:05")
    expect(PlanDoc.parse(plan.toString(), NOW, { person: PERSON }).updateUpdates()).toBe(0)
    // a block seen, or more than 3 days old as of the write (`PlanDates.isQuiet()`):  out of the list
    Markup.set<"epic-update">(el(plan, "up2"), { seen: "2026-10-01 10:00" })
    plan.updateStates()
    expect(toSee()[2]).toBe("up3@2026-10-01T09:05")
    const later = PlanDoc.parse(plan.toString(), new Date(2026, 9, 4, 9, 6))
    later.updateStates()
    expect(later.phaseElements.map((phase) => phase.getAttribute("to-see"))).toEqual([null, null, null])
    // a new block takes the next free id, after the highest
    el(plan, "up1").remove()
    plan.addPhaseUpdate(2, "new")
    plan.updateStates()
    expect(el(plan, "p2").querySelector("epic-update")!.id).toBe("up4")
  })

  test("Seen on an update (`up3`):  `inbox apply` stamps `seen`, logged;  out of its phase's `to-see`", () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "s", changes: "c" })
    plan.addPhaseUpdate(1, "split in two", { summary: "Split in two" })
    plan.addPhaseUpdate(1, "and again")
    plan.updateStates()
    expect(plan.applyMark({ id: "UP1", action: "seen", at: "2026-10-01T09:06:00Z" } as PlanMark)).toEqual({
      applied: true,
      did: "seen:  Split in two"
    })
    expect(el(plan, "up1").getAttribute("seen")).toBe("2026-10-01 09:05")
    expect(Array.from(plan.document.querySelectorAll("#log > epic-event")).at(-1)!.textContent).toBe(
      "UP1 seen:  Split in two"
    )
    expect(plan.applyMark({ id: "up1", action: "seen" } as PlanMark)).toEqual({ applied: true, did: "seen already" })
    plan.updateStates()
    expect(el(plan, "p1").getAttribute("to-see")).toBe("up2@2026-10-01T09:05")
    expect(plan.applyMark({ id: "up9", action: "seen" } as PlanMark)).toMatchObject({ applied: false, gone: true })
    expect(problems(plan)).toEqual([])
  })

  test("phase N done:  drops its bare labels and its prose updates;  a phase's own plan changes stay", () => {
    const plan = freshPlan()
    plan.addPhase("One", { symptom: "s", changes: "c" })
    plan.setPhase(1, "active")
    plan.addPhaseUpdate(1, "<p>widened</p>")
    const id = plan.addItem("todo", "found")
    el(plan, id).insertAdjacentHTML(
      "beforeend",
      '<p>Text.</p><epic-update at="2026-10-01 09:05" summary="Text" phase="1"><p>changed</p></epic-update>'
    )
    expect(plan.updateMarkers(1)).toHaveLength(2)
    plan.setPhase(1, "done")
    expect(plan.document.querySelectorAll("epic-update")).toHaveLength(1)
    expect(el(plan, "p1").querySelector(":scope > epic-update")).not.toBeNull()
  })

  test("UPDATE markers:  in an item's title while a phase is active;  done removes that phase's, the title back", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addPhase("Two")
    plan.addItem("todo", "before")
    plan.setPhase(1, "active")
    plan.addItem("issue", "found in P1")
    expect(el(plan, "t1").querySelector("epic-update")).toBeNull()
    const slot = el(plan, "i1").querySelector(':scope > [slot="title"]')!
    expect(slot.innerHTML).toBe('found in P1 <epic-update phase="1"></epic-update>')
    expect([el(plan, "i1").hasAttribute("title"), PlanItem.titleOf(el(plan, "i1"))]).toEqual([false, "found in P1"])
    expect(plan.updateMarkers(1)).toHaveLength(1)
    plan.setPhase(1, "done")
    plan.setPhase(2, "active")
    plan.addItem("limit", "found in P2")
    expect(plan.updateMarkers(1)).toHaveLength(0)
    expect(plan.updateMarkers(2)).toHaveLength(1)
    expect([el(plan, "i1").getAttribute("title"), el(plan, "i1").querySelector('[slot="title"]')]).toEqual([
      "found in P1",
      null
    ])
    expect(problems(plan)).toEqual([])
  })

  test("an UPDATE marker names a status change, `FIXED`, and says `Not in main` until it lands (T75)", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.setPhase(1, "active")
    plan.addItem("issue", "the help is missing", { requested: true })
    plan.addItem("todo", "a plain edit")
    plan.addItem("todo", "closed, then opened")
    const became = (id: string) => PlanItem.updateLabelOf(el(plan, id))!.getAttribute("became")
    // added:  a plain UPDATE
    expect(became("i1")).toBeNull()
    plan.fixedForReview("i1", "the help shows")
    plan.setDetails("t1", "<p>more about it</p>")
    plan.setItem("t2", "done")
    plan.setItem("t2", "open")
    expect([became("i1"), became("t1"), became("t2")]).toEqual(["fixed", null, "reopened"])
    // a plain edit after a status change keeps it
    plan.setDetails("i1", "<p>what was wrong</p>")
    expect(became("i1")).toBe("fixed")

    const unmerged = (id: string) => PlanItem.updateLabelOf(el(plan, id))!.getAttribute("unmerged")
    plan.landing = { branch: "epic-engine", ids: new Set(["i1", "t1"]), shas: [] }
    plan.updateStates()
    // fixed, not in main:  the pill;  a plain edit's label never has one
    expect([unmerged("i1"), unmerged("t1")]).toEqual(["epic-engine", null])
    plan.landing = { branch: "epic-engine", ids: new Set(), shas: [] }
    plan.updateStates()
    expect(unmerged("i1")).toBeNull()
    expect(problems(plan)).toEqual([])
  })

  test("an item taken up says UNDERWAY on its label, then FIXED (I295, language's I98)", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.setPhase(1, "active")
    plan.addItem("issue", "a step's target is underlined too", { requested: true })
    const became = () => PlanItem.updateLabelOf(el(plan, "i1"))!.getAttribute("became")
    plan.addStatus("i1", "Taken up at once:  agent language-quoted-head is on it.")
    expect(became()).toBe("underway")
    plan.fixedForReview("i1", "underlined whole")
    expect(became()).toBe("fixed")
    expect(problems(plan)).toEqual([])
  })

  test("Owen's check takes an UPDATE label off;  a later change puts it back (I285)", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.setPhase(1, "active")
    plan.addItem("issue", "the help is missing", { requested: true })
    plan.fixedForReview("i1", "the help shows")
    expect(PlanItem.updateLabelOf(el(plan, "i1"))!.getAttribute("became")).toBe("fixed")
    plan.applyMark({ id: "i1", action: "approve" } as PlanMark)
    expect(el(plan, "i1").getAttribute("status")).toBe("done")
    expect(PlanItem.updateLabelOf(el(plan, "i1"))).toBeNull()
    expect(
      el(plan, "i1").querySelector(':scope > [slot="title"]')?.innerHTML ?? el(plan, "i1").getAttribute("title")
    ).toBe("the help is missing")
    // a later change:  back again
    plan.setDetails("i1", "<p>what was wrong</p>")
    expect(PlanItem.updateLabelOf(el(plan, "i1"))).not.toBeNull()
    expect(problems(plan)).toEqual([])
  })
})

describe("PlanDoc moving and removing phases (epic `epic-engine` I480, T169)", () => {
  test("move past done phases:  the to-do ones take each other's places around them, the done ones keep theirs", () => {
    const plan = freshPlan()
    for (const name of ["A", "B", "C", "D", "E"]) plan.addPhase(name)
    plan.setPhase(2, "done")
    plan.setPhase(4, "done")
    expect(plan.movePhase(5, 1)).toBe(1)
    expect(plan.phases.map((phase) => `${phase.name} ${phase.status}`)).toEqual([
      "E todo",
      "B done",
      "A todo",
      "D done",
      "C todo"
    ])
    // onto a done phase's place:  the nearest to-do place back towards it
    expect(plan.movePhase(1, 4)).toBe(3)
    expect(plan.phases.map((phase) => phase.name)).toEqual(["A", "B", "E", "D", "C"])
    // deferred:  after the other to-do phases;  the last to-do one stays
    expect(plan.deferPhase(1)).toBe(5)
    expect(plan.deferPhase(5)).toBe(5)
    expect(problems(plan)).toEqual([])
  })

  test("remove a phase not started:  gone, its queued items unqueued, links to it plain words, later ones up a number", () => {
    const plan = freshPlan()
    for (const name of ["One", "Two", "Three"]) plan.addPhase(name)
    const todo = plan.addItem("todo", "Later")
    plan.queue(todo, "P2 · Two")
    plan.document.querySelector("#o1 > p")!.innerHTML =
      `See <a href="#p-two">P2 · Two</a> and <a href="#p-three">P3 · Three</a>.`
    expect(plan.removePhase(2)).toEqual({ id: "p-two", label: "P2", name: "Two", unqueued: [todo] })
    expect(plan.phases.map((phase) => `P${phase.number} ${phase.name}`)).toEqual(["P1 One", "P2 Three"])
    expect(el(plan, todo).hasAttribute("queued")).toBe(false)
    expect(el(plan, todo).hasAttribute("work")).toBe(false)
    expect(plan.document.querySelector("#o1 > p")!.innerHTML).toBe(
      `See P2 · Two and <a href="#p-three">P2 · Three</a>.`
    )
    expect(plan.findSection("log")!.textContent).toContain(
      `P2 Two:  removed, never started;  ${todo.toUpperCase()} unqueued`
    )
    expect(problems(plan)).toEqual([])
  })

  test("never a phase started, with commits, or with requests filed into it:  dropped keeps those", () => {
    const plan = freshPlan()
    for (const name of ["One", "Two", "Three"]) plan.addPhase(name)
    plan.setPhase(1, "active")
    expect(() => plan.removePhase(1)).toThrow(/it's active;  only a phase not started is removed/)
    plan.phase(2).insertAdjacentHTML("beforeend", `<epic-commit sha="abc1234">A commit</epic-commit>`)
    expect(() => plan.removePhase(2)).toThrow(/it has commits/)
    plan.addPhaseRequest(3, "r3", "Owen", "<p>Please</p>")
    expect(() => plan.removePhase(3)).toThrow(/r3 filed into it;  file them elsewhere first/)
    expect(plan.phases).toHaveLength(3)
  })

  test("the gear's Remove, applied:  gone;  started since, the mark dropped, saying why", () => {
    const plan = freshPlan()
    for (const name of ["One", "Two"]) plan.addPhase(name)
    expect(plan.applyMark({ id: "p-two", action: "remove" })).toEqual({
      applied: true,
      did: "removed:  never started, out of the page"
    })
    expect(plan.phases.map((phase) => phase.name)).toEqual(["One"])
    plan.setPhase(1, "active")
    expect(plan.applyMark({ id: "p-one", action: "remove" })).toMatchObject({ applied: false, gone: true })
    expect(plan.phases).toHaveLength(1)
  })
})

describe("PlanDoc rename (epic-workflow)", () => {
  /** The words of every link to `#id` in `plan`, in page order. */
  function linkWords(plan: PlanDoc, id: string) {
    return Array.from(plan.document.querySelectorAll(`a[href="#${id}"]`), (link) => link.textContent)
  }

  /** The last log line of `plan`. */
  function lastLog(plan: PlanDoc) {
    return Array.from(plan.document.querySelectorAll("#log > epic-event")).at(-1)!.textContent
  }

  test("a phase:  its title, the links saying it, a queued todo's work;  other words and history stay;  logged", () => {
    const plan = freshPlan()
    for (const name of ["One", "Two"]) plan.addPhase(name)
    const links = (words: string) =>
      `<p><a href="#p-two">${words}</a>, <a href="#p-two">Two</a>, <a href="#p-two">P2</a></p>`
    const todo = plan.addItem("todo", "see two", { details: links("P2 · Two") })
    // the first text goes into the Original Discussion:  its link is history
    plan.setDetails(todo, `${links("p2 · Two")}<p><a href="#p-two">the <b>next</b> phase</a></p>`)
    plan.queue(todo, "P2 · Two")

    expect(plan.renameEntry("P2", "  Second  Phase ")).toEqual({
      id: "p-two",
      label: "P2",
      was: "Two",
      title: "Second Phase",
      links: 2
    })
    expect(plan.phases.map((phase) => phase.name)).toEqual(["One", "Second Phase"])
    expect(el(plan, "p2").getAttribute("title")).toBe("Second Phase")
    // the text first, then its Original Discussion's history, as it was
    // its id stays the one made from its first name:  links and comments keep pointing at it
    expect(el(plan, "p2").id).toBe("p-two")
    expect(linkWords(plan, "p-two")).toEqual([
      "p2 · Second Phase",
      "Second Phase",
      "P2",
      "the next phase",
      "P2 · Two",
      "Two",
      "P2"
    ])
    expect(el(plan, todo).getAttribute("work")).toBe("P2 · Second Phase")
    expect(lastLog(plan)).toBe('P2 renamed:  "Two" -> "Second Phase" (2 links)')
    // a phase's number alone finds it too, and its name (today's, as a slug)
    expect(plan.renameEntry("2", "Two").links).toBe(2)
    expect(plan.renameEntry("two", "Second Phase").links).toBe(2)
    expect(plan.renameEntry("second-phase", "Two").id).toBe("p-two")
    expect(problems(plan)).toEqual([])
    expect(plan.check()).toEqual([])
  })

  test("an item:  its title slot's words, its UPDATE marker kept;  links saying `J1 · title` or the title;  HTML", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    const call = plan.addItem("judgement", "Old call")
    plan.setPhase(1, "active")
    const details =
      `<p><a href="#${call}">J1 · Old call</a>, <a href="#${call}">Old call</a>, <a href="#${call}">J1</a>, ` +
      `<a href="#${call}">see <code>Old call</code></a></p>`
    plan.addItem("todo", "links", { details })

    const renamed = plan.renameEntry("J1", "New call")
    expect(renamed).toEqual({ id: call, label: "J1", was: "Old call", title: "New call", links: 2 })
    const item = el(plan, call)
    // a change while P1 is under way:  stamped and flagged, the marker riding in its title slot
    expect(PlanItem.titleOf(item)).toBe("New call")
    expect(item.querySelector(':scope > [slot="title"] > epic-update')?.getAttribute("phase")).toBe("1")
    expect(item.getAttribute("changed")).toBeTruthy()
    expect(linkWords(plan, call)).toEqual(["J1 · New call", "New call", "J1", "see Old call"])

    plan.renameEntry(call, "The <code>x</code> call", { html: true })
    expect(PlanItem.titleOf(item)).toBe("The x call")
    expect(item.querySelector(':scope > [slot="title"] > code')?.textContent).toBe("x")
    expect(item.querySelectorAll(':scope > [slot="title"] > epic-update')).toHaveLength(1)
    expect(linkWords(plan, call)).toEqual(["J1 · The x call", "The x call", "J1", "see Old call"])

    // plain again, the phase done (its marker gone):  back to a `title`
    plan.renameEntry(call, "Plain call")
    plan.setPhase(1, "done")
    expect([item.getAttribute("title"), item.querySelector(':scope > [slot="title"]')]).toEqual(["Plain call", null])
    expect(problems(plan)).toEqual([])
    expect(plan.check()).toEqual([])
  })

  test("refuses no such phase or item, an empty title, or the title it has, changing nothing", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addItem("todo", "A todo")
    const before = plan.toString()
    expect(() => plan.renameEntry("P9", "X")).toThrow(/no phase P9/)
    expect(() => plan.renameEntry("t7", "X")).toThrow(/no item "t7"/)
    expect(() => plan.renameEntry("t1", "  ")).toThrow(/the new title is empty/)
    expect(() => plan.renameEntry("p1", "One")).toThrow(/P1 is titled "One" already/)
    expect(plan.toString()).toBe(before)
  })
})

////////////////
// ## Items
////////////////

describe("PlanDoc items", () => {
  test("numbers items per kind, each <epic-item> in its kind's section", () => {
    const plan = freshPlan()
    expect(plan.addItem("limit", "first")).toBe("t1")
    expect(plan.addItem("limit", "second", { details: "<p>why</p>" })).toBe("t2")
    expect(plan.addItem("issue", "an issue")).toBe("i1")
    expect(plan.addItem("test", "click it")).toBe("m1")
    expect(plan.addItem("judgement", "chose x")).toBe("j1")
    expect(Markup.read(el(plan, "t1"))).toEqual({
      id: "t1",
      title: "first",
      status: "open",
      limit: true,
      changed: PlanTime.isoTime(NOW)
    })
    expect(el(plan, "t2").innerHTML).toBe("<p>why</p>")
    for (const [id, section] of [
      ["t1", "todos"],
      ["i1", "issues"],
      ["m1", "tests"],
      ["j1", "judgements"]
    ])
      expect(el(plan, id).parentElement!.id).toBe(section)
    expect(() => plan.addItem("bug", "x")).toThrow(PlanDocError)
    expect(problems(plan)).toEqual([])
  })

  test("titles:  text in `title`, escaped once;  a title given as HTML with markup is a slot", () => {
    const plan = freshPlan()
    plan.addItem("todo", "use <ui-alert> & friends")
    expect(PlanItem.titleOf(el(plan, "t1"))).toBe("use <ui-alert> & friends")
    plan.addItem("todo", "the <code>x</code> API", { titleHTML: true })
    expect(el(plan, "t2").querySelector(':scope > span[slot="title"]')!.innerHTML).toBe("the <code>x</code> API")
    expect(plan.items("todo")[1]).toEqual({ id: "t2", title: "the x API", status: "open" })
    plan.addItem("todo", "a &amp; b", { titleHTML: true })
    expect(el(plan, "t3").getAttribute("title")).toBe("a & b")
  })

  test("closes and reopens, keeping the item;  a judgement call stays open until closed", () => {
    const plan = freshPlan()
    plan.addItem("issue", "flaky")
    expect(plan.setItem("I1", "done")).toBe("flaky")
    expect(plan.items("issue")).toEqual([{ id: "i1", title: "flaky", status: "done" }])
    plan.setItem("i1", "open")
    expect(plan.items("issue")[0]!.status).toBe("open")
    expect(() => plan.setItem("i9", "done")).toThrow(PlanDocError)
    expect(() => plan.setItem("i1", "gone")).toThrow(PlanDocError)
    plan.addItem("judgement", "nav starts on Topics")
    expect(plan.summary().open.judgement.map((open) => open.id)).toEqual(["j1"])
    plan.setItem("j1", "done")
    expect(plan.summary().open.judgement).toEqual([])
  })

  test("cancel:  canceled, closed;  reopen undoes it", () => {
    const plan = freshPlan()
    plan.addItem("todo", "moot")
    plan.setItem("t1", "canceled")
    expect(plan.items("todo")[0]!.status).toBe("canceled")
    expect(plan.summary().open.todo).toEqual([])
    plan.setItem("t1", "open")
    expect(plan.items("todo")[0]!.status).toBe("open")
  })
})

describe("PlanDoc questions and decisions", () => {
  /** `id:status` of every question, in order. */
  function order(plan: PlanDoc) {
    return Array.from(plan.findSection("questions")!.children, (item) => `${item.id}:${item.getAttribute("status")}`)
  }

  /** Option cards A and B (B recommended), as an agent writes them for the old markup. */
  const GRID =
    '<ui-grid class="spell-pros-cons" columns="2" stackable>' +
    '<ui-column><ui-segment><ui-label attach-to="top">A · Keep folds</ui-label><p>a</p></ui-segment></ui-column>' +
    '<ui-column><ui-segment><ui-label attach-to="top">B · Unfold <code>it</code> (recommended)</ui-label><p>b</p></ui-segment></ui-column>' +
    "</ui-grid>"

  test("one section (D13), in number order, open or answered (T151);  a decision is born answered", () => {
    const plan = freshPlan()
    expect(plan.addItem("decision", "first")).toBe("q1")
    plan.addItem("question", "which?")
    plan.addItem("decision", "second")
    plan.addItem("question", "and?")
    expect(order(plan)).toEqual(["q1:decided", "q2:open", "q3:decided", "q4:open"])
    expect(el(plan, "q1").hasAttribute("answered")).toBe(true)
    expect(plan.summary().open.question.map((item) => item.id)).toEqual(["q2", "q4"])
  })

  test("decide:  an <epic-answer> INTO the question, after its text;  it keeps its title and its place (T151)", () => {
    const plan = freshPlan()
    plan.addItem("question", "which browser?", { details: "<p>the options</p>" })
    plan.addItem("question", "later?")
    plan.addItem("decision", "earlier")
    expect(plan.decide("Q1", "Chrome first", { details: "<p>most readers</p>" })).toBe("q1")
    expect(order(plan)).toEqual(["q1:decided", "q2:open", "q3:decided"])
    const question = el(plan, "q1")
    expect([PlanItem.titleOf(question), question.hasAttribute("answered")]).toEqual(["which browser?", true])
    // no phase under way, and still `DECIDED` (epic `epic-engine` I290):  the title moves into its slot
    expect(question.innerHTML).toBe(
      '<span slot="title">which browser? <epic-update became="decided"></epic-update></span>' +
        '<epic-question><p>the options</p></epic-question><epic-answer title="Chrome first"><p>most readers</p></epic-answer>'
    )
    plan.decide("q2", "not now")
    // a question made with no details has its title's words as its text (I209):  the answer goes after them
    expect(el(plan, "q2").innerHTML).toBe(
      '<span slot="title">later? <epic-update became="decided"></epic-update></span>' +
        '<epic-question><p data-title-body=""><em>What it says on the tin.</em><epic-clarify></epic-clarify></p></epic-question><epic-answer title="not now"></epic-answer>'
    )
    // answering again replaces the answer;  the old one goes into the Original Discussion (I7), as prose
    plan.decide("q2", "maybe later")
    expect(kids(el(plan, "q2"))).toEqual(["epic-question", "epic-answer", "epic-original"])
    expect(el(plan, "q2").querySelector("epic-answer")!.getAttribute("title")).toBe("maybe later")
    expect(el(plan, "q2").querySelector("epic-version")!.textContent).toBe("Answer · not now")
    // the same answer again:  nothing more kept
    plan.decide("q2", "maybe later")
    expect(el(plan, "q2").querySelectorAll("epic-version").length).toBe(1)
    plan.addItem("limit", "x")
    expect(() => plan.decide("t1", "nope")).toThrow(PlanDocError)
    expect(problems(plan)).toEqual([])
    expect(plan.check()).toEqual([])
  })

  test("an agent's old option grid comes in as <epic-choices>;  decide --option marks the chosen one", () => {
    const plan = freshPlan()
    plan.addItem("question", "which way?", { details: `<p>why</p>${GRID}` })
    // the question as asked in an <epic-question> (P14)
    expect(kids(el(plan, "q1"))).toEqual(["epic-question", "epic-choices"])
    const options = Array.from(el(plan, "q1").querySelectorAll("epic-option"), (option) => Markup.read(option))
    expect(options).toEqual([
      { letter: "A", title: "Keep folds" },
      { letter: "B", recommended: true }
    ])
    expect(el(plan, "q1").querySelector('epic-option[letter="B"] > [slot="title"]')!.innerHTML).toBe(
      "Unfold <code>it</code>"
    )
    expect(plan.optionCards(plan.item("q1"))).toEqual([
      { letter: "A", title: "Keep folds", recommended: false },
      { letter: "B", title: "Unfold it", recommended: true }
    ])
    plan.decide("q1", "way B", { option: "b" })
    expect(el(plan, "q1").querySelector("epic-choices")!.getAttribute("chosen")).toBe("B")
    expect(kids(el(plan, "q1"))).toEqual(["epic-question", "epic-choices", "epic-answer"])
    plan.decide("q1", "way A", { option: "A" })
    expect(el(plan, "q1").querySelector("epic-choices")!.getAttribute("chosen")).toBe("A")
    expect(() => plan.decide("q1", "way C", { option: "C" })).toThrow(PlanDocError)
    expect(problems(plan)).toEqual([])
  })

  test("P14:  an agent's old prose shapes come in as elements, option grids on ANY item kind and inside a reply", () => {
    const plan = freshPlan()
    const code =
      '<ui-accordion class="spell-code" appearance="styled" open="0"><ui-title>a.ts · 1 line</ui-title>' +
      '<ui-content><pre><code class="language-ts">const a = 1</code></pre></ui-content></ui-accordion>'
    plan.addItem("judgement", "which way?", {
      details:
        `<p>The call.</p><p><b>The options:</b></p>${GRID}<p><b>Net effect (A):</b></p><ul><li>n</li></ul>${code}` +
        '<ui-message class="plan-update" state="warning" heading="UPDATE"><p>changed</p></ui-message>'
    })
    expect(kids(el(plan, "j1"))).toEqual(["p", "p", "epic-choices", "epic-net-effect", "epic-code", "epic-note"])
    expect(Markup.read(el(plan, "j1").querySelector("epic-code")!)).toEqual({
      title: "a.ts · 1 line",
      language: "ts",
      open: true
    })
    // a reply holding an option grid (Owen's "visual bobbles" on J8):  its cards are <epic-choices> too
    plan.setDetails(
      "j1",
      '<div class="plan-reply"><div class="plan-reply-title"><b>Claude</b> · <time>2026-10-07 10:50</time> · re:  "J8"</div>' +
        `<p>Two ways.</p>${GRID}</div>`,
      { append: true }
    )
    expect(kids(el(plan, "j1").querySelector("epic-reply")!)).toEqual(["p", "epic-choices"])
    // a details page has no elements:  each as the prose it draws
    const html = plan.textOf(plan.item("j1")).detailsHtml
    expect(html).not.toMatch(/<epic-/)
    expect(html).toContain("<p><b>Net effect (A):</b></p><ul><li>n</li></ul>")
    expect(html).toContain("<p><b>a.ts · 1 line</b></p><pre>const a = 1</pre>")
    // a phase's Updated line and its fields take them too
    plan.addPhase("One", { goal: "<p><b>Net effect:</b></p><ul><li>g</li></ul>" })
    plan.addPhaseUpdate(1, '<ui-message class="plan-update" heading="DONE · J1"><p>moved</p></ui-message>')
    expect(kids(el(plan, "p1").querySelector('epic-field[name="goal"]')!)).toEqual(["epic-net-effect"])
    expect(kids(el(plan, "p1").querySelector("epic-update")!)).toEqual(["epic-note"])
    expect(problems(plan)).toEqual([])
  })

  test("P14:  a question's lead, the question as asked, goes in an <epic-question>;  up to a label line or an element", () => {
    const plan = freshPlan()
    plan.addItem("question", "which?", {
      details: `<p>Which way?</p><ul><li>context</li></ul><p><b>The options:</b></p>${GRID}`
    })
    expect(kids(el(plan, "q1"))).toEqual(["epic-question", "p", "epic-choices"])
    expect(kids(el(plan, "q1").querySelector("epic-question")!)).toEqual(["p", "ul"])
    // written in the new markup:  as it comes
    plan.addItem("question", "and?", { details: "<p>lead</p><epic-question><p>asked</p></epic-question>" })
    expect(kids(el(plan, "q2"))).toEqual(["epic-question", "p"])
    // only a question's:  a todo's text stays prose
    plan.addItem("todo", "do it", { details: "<p>the work</p>" })
    expect(kids(el(plan, "t1"))).toEqual(["p"])
    // its text as a reader reads it:  the question first, no label of its own
    expect(plan.textOf(plan.item("q1")).details).toMatch(/^Which way\?/)
  })

  test("closing an answered question supersedes it;  reopening puts it back in force;  an unanswered one reopens open", () => {
    const plan = freshPlan()
    plan.addItem("decision", "one")
    plan.addItem("question", "two?")
    plan.setItem("q1", "done")
    plan.setItem("q2", "done")
    expect(order(plan)).toEqual(["q1:done", "q2:done"])
    plan.setItem("q1", "open")
    plan.setItem("q2", "open")
    expect(order(plan)).toEqual(["q1:decided", "q2:open"])
  })

  test("an old decision's id on an answer (d7) finds its question, and stays on a new answer", () => {
    const plan = freshPlan()
    plan.addItem("question", "which?")
    plan.decide("q1", "this")
    Markup.set(el(plan, "q1").querySelector("epic-answer")!, { id: "d7" })
    expect(plan.item("D7").id).toBe("q1")
    plan.decide("q1", "that")
    expect(el(plan, "q1").querySelector(":scope > epic-answer")!.id).toBe("d7")
    expect(plan.document.querySelectorAll("#d7").length).toBe(1)
    expect(el(plan, "q1").querySelector("epic-version")!.textContent).toBe("D7 · this")
    plan.setItem("d7", "done")
    expect(el(plan, "q1").getAttribute("status")).toBe("done")
    expect(plan.check()).toEqual([])
  })
})

////////////////
// ## States and review
////////////////

describe("PlanDoc states", () => {
  /** `state` of each item id, after the whole-doc pass. */
  function stateOf(plan: PlanDoc, ...ids: string[]) {
    plan.updateStates()
    return ids.map((id) => el(plan, id).getAttribute("state"))
  }

  test("stamps every change:  changed (ISO local time);  bedtime during a /bedtime run, until reviewed", () => {
    const plan = freshPlan()
    const stamp = PlanTime.isoTime(NOW)
    expect(stamp).toMatch(/^2026-10-01T09:05:00[+-]\d\d:\d\d$/)
    plan.addItem("issue", "one")
    plan.addItem("question", "two?")
    const changed = (id: string) => el(plan, id).getAttribute("changed")
    for (const id of ["i1", "q1"]) el(plan, id).removeAttribute("changed")
    plan.setItem("i1", "done")
    plan.decide("q1", "yes")
    expect([changed("i1"), changed("q1")]).toEqual([stamp, stamp])
    plan.startBedtime("P1")
    plan.addItem("todo", "overnight")
    plan.defer("i1")
    const bedtime = (id: string) => el(plan, id).hasAttribute("bedtime")
    expect([bedtime("t1"), bedtime("i1"), bedtime("q1")]).toEqual([true, true, false])
    plan.review("t1")
    plan.queue("i1", "fix it")
    expect([bedtime("t1"), bedtime("i1")]).toEqual([false, false])
    // a backfilled review is stamped that day, not now
    plan.review("q1", { date: "2026-09-20" })
    expect(changed("q1")).toBe(PlanTime.isoTime(new Date(2026, 8, 20)))
  })

  test("colours items:  attention, progress (Claude on it), scheduled (queued work), quiet (a limit), recent, old", () => {
    const plan = freshPlan()
    Markup.set(plan.page, { recentSince: PlanTime.isoTime(new Date(2026, 8, 30)) })
    plan.addItem("question", "open?")
    plan.addItem("judgement", "chose x")
    plan.addItem("judgement", "chose y")
    plan.addItem("issue", "bug")
    plan.addItem("issue", "fixed long ago")
    plan.addItem("limit", "limit")
    plan.addItem("todo", "later")
    plan.addItem("test", "click it")
    plan.addItem("decision", "settled")
    plan.addItem("todo", "underway")
    plan.review("j2")
    plan.queue("i1", "fix it")
    plan.setItem("i2", "done")
    el(plan, "i2").setAttribute("changed", PlanTime.isoTime(new Date(2026, 8, 1)))
    Markup.set(el(plan, "t2"), { working: true })
    plan.addStatus("t3", "Do it.")
    plan.addStatus("q2", "Look again at the decision.")
    expect(stateOf(plan, "q1", "j1", "j2", "i1", "i2", "t1", "t2", "m1", "t3", "q2")).toEqual([
      "attention",
      "attention",
      "open",
      "scheduled",
      "recent",
      "quiet",
      "progress",
      "open",
      "progress",
      "progress"
    ])
    plan.finishStatus("t3")
    plan.finishStatus("q2")
    expect(stateOf(plan, "t3", "q2")).toEqual(["open", "recent"])
    // decided or done stays green however old (Owen, 2026-10-08):  `recent-since` colours nothing any more
    Markup.set(plan.page, { recentSince: PlanTime.isoTime(new Date(2026, 9, 2)) })
    expect(stateOf(plan, "i2", "q2")).toEqual(["recent", "recent"])
    Markup.set(plan.page, { recentSince: undefined })
    expect(stateOf(plan, "i2", "q2")).toEqual(["recent", "recent"])
    // nor does a /bedtime run:  an open item it touched keeps its colour
    Markup.set<"epic-item">(el(plan, "t1"), { bedtime: true })
    expect(stateOf(plan, "t1")).toEqual(["quiet"])
    expect(problems(plan)).toEqual([])
  })

  test("grey is only for no longer relevant (canceled);  a review that settles an open item makes it green", () => {
    const plan = freshPlan()
    plan.addItem("issue", "moot")
    plan.addItem("limit", "accepted as it is")
    plan.addItem("limit", "followed up")
    plan.addItem("judgement", "revisited")
    plan.addItem("todo", "detailed now")
    plan.setItem("i1", "canceled")
    plan.applyMark({ id: "t1", action: "approve" })
    plan.applyMark({ id: "t2", action: "todo" })
    // a revisit Claude talked over, a Do Now done (`inbox done`):  answered, still open, so yellow (J10)
    plan.review("j1")
    plan.reviewedAs(el(plan, "j1"), "revisit")
    plan.reviewedAs(el(plan, "t3"), "now")
    expect(stateOf(plan, "i1", "t1", "t2", "j1", "t3")).toEqual(["old", "recent", "recent", "open", "open"])
    // a later revisit unsettles it again
    plan.reviewedAs(el(plan, "t1"), "revisit")
    expect(stateOf(plan, "t1")).toEqual(["quiet"])
    expect(problems(plan)).toEqual([])
  })

  // epic `epic-engine` I411:  I88, reopened for his check, still drew grey by its old `handled`
  test("an open fix waiting for his check is orange, never grey, though a phase once handled it", () => {
    const plan = freshPlan()
    plan.addItem("issue", "fixed long ago", { calm: true })
    const item = el(plan, "i1")
    item.setAttribute("handled", "p-the-new-flow")
    expect(stateOf(plan, "i1")).toEqual(["handled"])
    item.setAttribute("fixed", "")
    expect(stateOf(plan, "i1")).toEqual(["replied"])
    item.setAttribute("requested", "")
    expect(stateOf(plan, "i1")).toEqual(["requested"])
  })

  describe("One Color Each (epic `epic-engine` P63)", () => {
    test("an issue filed from his own words, closed by Claude:  light orange until he reviews it;  Claude's own stays grey", () => {
      const plan = freshPlan()
      plan.addItem("issue", "he asked", { calm: true, requested: true })
      plan.addItem("issue", "tripped over", { calm: true })
      plan.addItem("issue", "marked after filing", { calm: true })
      expect(plan.setRequested("i3")).toBe("requested")
      expect(plan.setRequested("i3")).toBeUndefined()
      for (const id of ["i1", "i2", "i3"]) plan.setItem(id, "done")
      expect(stateOf(plan, "i1", "i2", "i3")).toEqual(["requested", "handled", "requested"])
      plan.review("i1")
      expect(stateOf(plan, "i1")).toEqual(["recent"])
      expect(() => plan.addItem("judgement", "no", { requested: true })).toThrow(PlanDocError)
      plan.addItem("judgement", "a call")
      expect(() => plan.setRequested("j1")).toThrow(PlanDocError)
      expect(problems(plan)).toEqual([])
    })

    // epic `epic-engine` T88:  a request from another epic becomes a todo, light orange once done too
    test("a todo filed from his own words, done:  light orange until he reviews it;  any other todo green;  a limit never", () => {
      const plan = freshPlan()
      plan.addItem("todo", "he asked", { requested: true })
      plan.addItem("todo", "Claude's own")
      plan.addItem("limit", "a limit")
      expect(plan.setRequested("t2")).toBe("requested")
      for (const id of ["t1", "t2"]) plan.setItem(id, "done")
      expect(stateOf(plan, "t1", "t2")).toEqual(["requested", "requested"])
      plan.review("t1")
      expect(stateOf(plan, "t1")).toEqual(["recent"])
      expect(() => plan.setRequested("t3")).toThrow(PlanDocError)
      expect(() => plan.addItem("limit", "no", { requested: true })).toThrow(PlanDocError)
      expect(problems(plan)).toEqual([])
    })

    test("a manual test:  orange until its phase is done, then yellow;  no phase, yellow", () => {
      const plan = freshPlan()
      plan.addItem("test", "no phase")
      plan.addPhase("Build")
      plan.setPhase(1, "active")
      plan.addItem("test", "while it's built")
      expect(stateOf(plan, "m1", "m2")).toEqual(["open", "replied"])
      plan.setPhase(1, "done")
      plan.updateStates()
      expect(stateOf(plan, "m1", "m2")).toEqual(["open", "open"])
    })
  })

  test("calm (Owen, 2026-10-07):  a call and an issue yellow, not red (a call grey until 2026-11-14);  the id chip's urgency, applied", () => {
    const plan = freshPlan()
    plan.addItem("judgement", "follows WWOD", { calm: true })
    plan.addItem("judgement", "a real choice")
    plan.addItem("issue", "minor", { calm: true })
    expect(el(plan, "j1").hasAttribute("calm")).toBe(true)
    expect(stateOf(plan, "j1", "j2", "i1")).toEqual(["open", "attention", "open"])
    expect(() => plan.addItem("question", "calm?", { calm: true })).toThrow(PlanDocError)
    // Owen's id chip, applied:  urgent again, and back;  the same twice changes nothing
    expect(plan.setCalm("j1", false)).toBe("urgent")
    expect(plan.setCalm("j2", true)).toBe("not urgent")
    expect(plan.setCalm("j2", true)).toBeUndefined()
    expect(stateOf(plan, "j1", "j2")).toEqual(["attention", "open"])
    plan.addItem("question", "which?")
    expect(() => plan.setCalm("q1", true)).toThrow(PlanDocError)
    expect(problems(plan)).toEqual([])
  })

  test("not on main yet (I273):  a done phase and item say so, a calm call stays blue;  yellow once it lands", () => {
    const plan = freshPlan()
    plan.addPhase("Polish")
    plan.addPhase("Later")
    plan.setPhase(1, "active")
    plan.addItem("judgement", "picked the short name", { calm: true })
    plan.addItem("judgement", "an older call", { calm: true })
    Markup.set(el(plan, "j2"), { phase: undefined })
    plan.addItem("issue", "the help is missing")
    plan.addStatus("i1", "adding the help")
    plan.finishStatus("i1", "the help shows")
    plan.setItem("i1", "done")
    plan.setPhase(1, "done")
    const unmerged = (selector: string) => plan.document.querySelector(selector)!.getAttribute("unmerged")
    const phases = () => plan.phaseElements.map((phase) => phase.getAttribute("unmerged"))

    // `editor P1:` and `editor I1:` not on main;  another epic's `other I2:` names nothing here
    plan.landing = { branch: "editor", ids: new Set(["p1", "i1"]), shas: ["abc1234def"] }
    plan.updateStates()
    expect(phases()).toEqual(["editor", null])
    expect(unmerged("#i1")).toBe("editor")
    expect(unmerged("#i1 > epic-status")).toBe("editor")
    // made in P1, whose work isn't on main:  blue;  one from no phase stays yellow
    expect(stateOf(plan, "j1", "j2")).toEqual(["progress", "open"])

    // a listed commit not on main counts too, by a prefix either way
    plan.landing = { branch: "editor", ids: new Set(), shas: ["abc1234def"] }
    plan.addCommit({ item: "j2" }, "abc1234", "the call's commit")
    plan.updateStates()
    expect(stateOf(plan, "j1", "j2")).toEqual(["open", "progress"])
    expect(phases()).toEqual([null, null])

    // its phase's later work not on main, but a commit of it from after the call is (I439):  landed, yellow
    const made = Date.parse(el(plan, "j1").getAttribute("changed")!)
    plan.landing = { branch: "editor", ids: new Set(["p1"]), shas: [], landed: new Map([["p1", made + 60_000]]) }
    plan.updateStates()
    expect(stateOf(plan, "j1")).toEqual(["open"])
    // main's last commit of P1 is from before the call:  still blue
    plan.landing = { branch: "editor", ids: new Set(["p1"]), shas: [], landed: new Map([["p1", made - 60_000]]) }
    plan.updateStates()
    expect(stateOf(plan, "j1")).toEqual(["progress"])
    // retitled since:  made when it was first judged, not at the retitle
    Markup.set(el(plan, "j1"), { judged: PlanTime.isoTime(new Date(made - 120_000)) })
    plan.updateStates()
    expect(stateOf(plan, "j1")).toEqual(["open"])

    // landed:  every mark gone, the calls yellow
    plan.landing = { branch: "editor", ids: new Set(), shas: [] }
    plan.updateStates()
    expect([unmerged("#i1"), unmerged("#i1 > epic-status")]).toEqual([null, null])
    expect(stateOf(plan, "j1", "j2")).toEqual(["open", "open"])
    // no landing (no git):  nothing changes
    plan.landing = undefined
    expect(plan.updateLanded()).toBe(0)
    expect(problems(plan)).toEqual([])
  })

  test("replied (Owen, 2026-10-09):  orange while Claude's last reply holds options nothing is picked in", () => {
    const plan = freshPlan()
    const reply = (at: string, cards = true) =>
      `<epic-reply from="Claude" at="${at}"><p>Which?</p>` +
      (cards
        ? '<epic-choices><epic-option letter="A" title="One"></epic-option>' +
          '<epic-option letter="B" title="Two"></epic-option></epic-choices>'
        : "") +
      "</epic-reply>"
    for (const title of ["answered, reviewed", "asked in prose", "picked", "Owen wrote back", "closed", "queued"])
      plan.addItem("judgement", title)
    plan.addItem("question", "open?")
    for (const id of ["j1", "j2", "j3", "j4", "j5", "j6"]) plan.review(id)
    // reviewed, still open:  yellow (no longer red for want of a review) ...
    expect(stateOf(plan, "j1")).toEqual(["open"])
    for (const id of ["j1", "j3", "j4", "j5", "j6", "q1"])
      plan.setDetails(id, reply("2026-10-01 09:20"), { append: true })
    plan.setDetails("j2", reply("2026-10-01 09:20", false), { append: true })
    // ... until Claude answers with cards:  orange, ahead of a question's red;  asked in prose:  as before
    expect(stateOf(plan, "j1", "j2", "q1")).toEqual(["replied", "open", "replied"])
    // a pick, a newer reply from Owen, closing it, or work queued:  no longer waiting on his pick
    plan.chooseOption(el(plan, "j3"), "B", 0)
    plan.keepNote("j4", { note: "neither", action: "revisit", when: "soon", at: "2026-10-01T09:30:00" })
    plan.setItem("j5", "done")
    plan.queue("j6", "do A")
    expect(stateOf(plan, "j3", "j4", "j5", "j6")).toEqual(["open", "open", "recent", "scheduled"])
    // Claude answers Owen again, with cards:  orange again
    plan.setDetails("j4", reply("2026-10-01 09:40"), { append: true })
    expect(stateOf(plan, "j4")).toEqual(["replied"])
    expect(problems(plan)).toEqual([])
  })

  test("overnight:  every item added in bedtime mode, for good (I3);  none before", () => {
    const plan = freshPlan()
    plan.addItem("todo", "by day")
    plan.startBedtime("P1")
    plan.addItem("judgement", "by night")
    plan.addItem("decision", "settled by night")
    plan.finishBedtime()
    plan.review("j1")
    const overnight = (id: string) => el(plan, id).hasAttribute("overnight")
    expect([overnight("t1"), overnight("j1"), overnight("q1")]).toEqual([false, true, true])
    expect(problems(plan)).toEqual([])
  })

  test("items added while a phase is active carry it;  each phase ends with what it raised that isn't reviewed", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addPhase("Two")
    plan.addItem("todo", "before any phase")
    plan.setPhase(1, "active")
    plan.addItem("issue", "reviewed")
    plan.addItem("judgement", "a call")
    plan.addItem("limit", "a limit")
    plan.addItem("todo", "closed")
    plan.addItem("question", "which?")
    plan.addItem("todo", "queued")
    plan.review("i1")
    plan.setItem("t3", "done")
    plan.queue("t4", "do it")
    expect(["t1", "i1", "q1"].map((id) => el(plan, id).getAttribute("phase"))).toEqual([null, "1", "1"])
    plan.updateStates()
    const line = el(plan, "p1").querySelector(':scope > epic-field[name="to-review"]')!
    // each an `<epic-mark item link>` (epic `epic-engine` P45), drawn in its item's state colour
    const marks = Array.from(line.children, (mark) => `${mark.localName} ${mark.getAttribute("item")}`)
    expect(marks).toEqual(["epic-mark q1", "epic-mark j1", "epic-mark t2"])
    expect(Array.from(line.children).every((mark) => mark.hasAttribute("link"))).toBe(true)
    expect(line.textContent).toBe(", , ")
    expect(line.nextElementSibling).toBe(null)
    // written once:  the same marks again change nothing
    expect(plan.updateToReview(el(plan, "p1"))).toBe(false)
    expect(el(plan, "p2").querySelector('[name="to-review"]')).toBe(null)
    for (const id of ["q1", "j1", "t2"]) plan.review(id)
    plan.updateStates()
    expect(el(plan, "p1").querySelector('[name="to-review"]')).toBe(null)
    expect(problems(plan)).toEqual([])
  })
})

describe("PlanDoc taken in a phase (`taken-in`, epic-engine I128)", () => {
  /** Each item's `taken-in`, after the whole-doc pass. */
  function takenIn(plan: PlanDoc, ...ids: string[]) {
    plan.updateStates()
    return ids.map((id) => el(plan, id).getAttribute("taken-in"))
  }

  test("an issue or todo closed while a phase is active is taken in it;  a judgement isn't;  reopened, none", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addPhase("Two")
    plan.addItem("issue", "bug")
    plan.addItem("todo", "chore")
    plan.addItem("judgement", "chose x")
    plan.setPhase(2, "active")
    for (const id of ["i1", "t1", "j1"]) plan.setItem(id, "done")
    expect(takenIn(plan, "i1", "t1", "j1")).toEqual(["p-two", "p-two", null])
    // keeps the first:  closed again under another active phase
    plan.setPhase(2, "done")
    plan.setPhase(1, "active")
    plan.setItem("i1", "done")
    expect(takenIn(plan, "i1")).toEqual(["p-two"])
    plan.setItem("i1", "open")
    plan.setItem("t1", "canceled")
    expect(takenIn(plan, "i1", "t1")).toEqual([null, null])
    expect(problems(plan)).toEqual([])
  })

  test("a closed item a phase's text links:  taken in the latest DONE phase linking it, else the active one", () => {
    const plan = freshPlan()
    for (const name of ["One", "Two", "Three", "Four"]) plan.addPhase(name)
    for (const title of ["filed", "fixed", "moot", "planned"]) plan.addItem("issue", title)
    plan.addItem("judgement", "accepted")
    plan.setPhaseFields(1, { changes: '<p>Files <a href="#i1">I1</a>, <a href="#i2">I2</a></p>' })
    plan.setPhaseFields(2, { changes: '<p>Fixes <a href="#I1">I1</a>, <a href="#i3">I3</a>, <a href="#j1">J1</a></p>' })
    plan.setPhaseFields(3, { changes: '<p>Fixes <epic-link item="i2"></epic-link></p>' })
    plan.setPhaseFields(4, { changes: '<p>Will fix <a href="#i4">I4</a></p>' })
    plan.setPhase(1, "done")
    plan.setPhase(2, "done")
    // closed with no phase active:  only the links say where
    for (const id of ["i1", "j1"]) plan.setItem(id, "done")
    plan.setPhase(3, "active")
    for (const id of ["i2", "i4"]) plan.setItem(id, "done")
    plan.setItem("i3", "canceled")
    // the links give I1 and J1 the last done phase linking them;  the active P3 took I2 and I4 as they closed
    expect(takenIn(plan, "i1", "i2", "i3", "i4", "j1")).toEqual(["p-two", "p-three", null, "p-three", "p-two"])
    expect(plan.updateStates()).toBe(0)
  })
})

describe("PlanDoc review", () => {
  /** States of `kind`'s section, by id, under `filter`. */
  function states(plan: PlanDoc, kind: string, filter?: string) {
    const section = plan.reviewSections({ filter }).find((s) => s.kind === kind)!
    return Object.fromEntries(section.items.map((item) => [item.id, item.state]))
  }

  test("marks reviewed, deferred and to do, as attributes (the element draws the label)", () => {
    const plan = freshPlan()
    for (const title of ["one", "two", "three", "four"]) plan.addItem("issue", title, { details: "<p>x</p>" })
    expect(plan.review("I1")).toBe("one")
    plan.defer("i2")
    plan.queue("i3", "fix it")
    expect(states(plan, "issue", "all")).toEqual({ I1: "reviewed", I2: "deferred", I3: "queued", I4: "outstanding" })
    expect(Markup.read(el(plan, "i3"))).toMatchObject({ queued: "2026-10-01", work: "fix it", reviewed: "2026-10-01" })
    plan.review("i2")
    expect(el(plan, "i2").hasAttribute("deferred")).toBe(false)
    plan.unqueue("i3")
    expect(states(plan, "issue", "all")).toMatchObject({ I3: "reviewed" })
    expect(el(plan, "i3").hasAttribute("work")).toBe(false)
  })

  test("counts closed, decided, and items a decision links to as reviewed;  not from its Original Discussion", () => {
    const plan = freshPlan()
    plan.addItem("limit", "linked")
    plan.addItem("limit", "struck")
    plan.addItem("limit", "neither")
    plan.setItem("t2", "done")
    plan.addItem("decision", "accept it", { details: '<p>see <a href="#t1">T1</a></p>' })
    expect(states(plan, "limit", "all")).toEqual({ T1: "reviewed", T2: "reviewed", T3: "outstanding" })
    plan.setDetails("q1", "<p>nothing linked now</p>")
    expect(states(plan, "limit", "all")).toEqual({ T1: "outstanding", T2: "reviewed", T3: "outstanding" })
  })

  test("filters:  unreviewed (default), open, reviewed, queued;  counts what isn't reviewed", () => {
    const plan = freshPlan()
    for (const title of ["a", "b", "c", "d"]) plan.addItem("todo", title)
    plan.review("t1")
    plan.defer("t2")
    plan.queue("t3", "build it")
    plan.setItem("t1", "done")
    const ids = (filter?: string) => Object.keys(states(plan, "todo", filter))
    expect(ids()).toEqual(["T2", "T4"])
    expect(ids("open")).toEqual(["T2", "T3", "T4"])
    expect(ids("reviewed")).toEqual(["T1", "T3"])
    expect(ids("queued")).toEqual(["T3"])
    const todos = plan.reviewSections().find((s) => s.kind === "todo")!
    expect([todos.notReviewed, todos.total]).toEqual([2, 4])
    expect(() => plan.reviewSections({ filter: "nope" })).toThrow(PlanDocError)
  })

  test("sections in page order;  Questions holds the Q items, open and answered", () => {
    const plan = freshPlan()
    plan.addItem("question", "which?")
    plan.decide("q1", "this one")
    plan.addItem("question", "and?")
    const sections = plan.reviewSections({ filter: "all" })
    expect(sections.map((s) => s.label)).toEqual([
      "Questions",
      "Judgement calls",
      "Todo",
      "Todo (limits)",
      "Issues",
      "Manual tests"
    ])
    expect(sections[0]!.items.map((item) => [item.id, item.state])).toEqual([
      ["Q1", "reviewed"],
      ["Q2", "outstanding"]
    ])
  })

  test("the recommendation:  the recommended option, else a label, then a bold lead, never a table cell", () => {
    const plan = freshPlan()
    plan.addItem("question", "cards", {
      details:
        '<epic-choices><epic-option letter="A" title="Mark + links" recommended></epic-option>' +
        '<epic-option letter="B" title="Other"></epic-option></epic-choices>'
    })
    plan.addItem("question", "bold", {
      details:
        "<table><tr><td>yes (recommended)</td></tr></table><p><b>Skip short sections (recommended)</b>:  cheap</p>"
    })
    plan.addItem("question", "none", { details: "<p>no idea yet</p>" })
    plan.addItem("question", "bare")
    const items = plan.reviewSections().find((s) => s.kind === "question")!.items
    expect(items.map((item) => item.recommendation)).toEqual(["A · Mark + links", "Skip short sections", null, null])
  })

  test("status:  last review date and count, deferred, the to-do list", () => {
    const plan = freshPlan()
    expect(plan.reviewStatus()).toEqual({ last: null, reviewedThen: 0, deferred: 0, queued: [] })
    plan.addItem("issue", "one")
    plan.addItem("issue", "two")
    plan.addItem("issue", "three")
    plan.review("i1")
    plan.queue("i2", "fix it")
    plan.defer("i3")
    expect(plan.reviewStatus()).toEqual({
      last: "2026-10-01",
      reviewedThen: 2,
      deferred: 1,
      queued: [{ id: "I2", title: "two", work: "fix it", queued: "2026-10-01" }]
    })
  })

  test("picker spec:  a checkbox per open item, its whole text (cards as prose), its state a badge", () => {
    const plan = freshPlan()
    const details =
      '<p>why:  see <a href="#t1">T1</a> and <a href="../../scripts/x.js">x.js</a></p>' +
      '<epic-choices><epic-option letter="A" title="Keep" recommended><p>a</p></epic-option></epic-choices>'
    for (const title of ["one", "two", "three", "struck"]) plan.addItem("question", title, { details })
    plan.addItem("issue", "queued")
    plan.queue("i1", "fix")
    plan.review("q2")
    plan.defer("q3")
    plan.setItem("q4", "canceled")
    const section = plan.reviewSections({ filter: "open" }).find((s) => s.kind === "question")!
    const spec = ItemPicker.spec(
      plan,
      "/r/docs/epics/demo/demo.plan.html",
      section,
      plan.reviewStatus(),
      "/r/docs/details"
    )
    const [question] = spec.questions
    expect(question!.options.map((o) => [o.letter, o.checked, o.done, o.state.icon, o.state.color])).toEqual([
      ["Q1", true, false, "circle outline", "red"],
      ["Q2", false, true, "circle check", "red"],
      ["Q3", true, false, "circle pause", "red"]
    ])
    expect(question!.options[0]!.body).toBe(
      '<p>why:  see <a href="../epics/demo/demo.plan.html#t1">T1</a> and <a href="../scripts/x.js">x.js</a></p>' +
        "<div><p><b>Choices</b></p><div><p><b>A · Keep (recommended)</b></p><p>a</p></div></div>"
    )
    expect(spec.where.epic).toBe("Demo Plan (<code>demo</code>)")
    const issues = plan.reviewSections({ filter: "open" }).find((s) => s.kind === "issue")!
    const picker = ItemPicker.spec(plan, "/r/x.plan.html", issues, plan.reviewStatus(), "/r")
    // queued work is blue, agreed and not started (epic `epic-engine` P63)
    expect(picker.questions[0]!.options.map((option) => option.state.color)).toEqual(["blue"])
  })
})

////////////////
// ## Commits
////////////////

describe("PlanDoc commits", () => {
  const SHA = "cd6a9d7600000000000000000000000000000001"
  const BASE = "https://github.com/spell-app/spell-app"

  test("reads phase and item commits from subjects", () => {
    const parse = (subject: string) => PlanCommits.parseCommitSubject(subject)!
    expect(parse("P1:  Side Bar And Chrome -- Spell Docs + Review tabs")).toEqual({
      epic: null,
      phases: ["1"],
      items: [],
      title: "Side Bar And Chrome",
      sentence: "Spell Docs + Review tabs"
    })
    expect(parse("outline-spell P28:  Dragging Cards -- drag").epic).toBe("outline-spell")
    expect(parse("fix I3:  the label").epic).toBe(null)
    // phases and items together, an item range spelled out (r17:  the commit rule names every id)
    expect(parse("spanish P22, J110-J112:  Card Checks -- x")).toMatchObject({
      phases: ["22"],
      items: ["j110", "j111", "j112"]
    })
    expect(parse("epic-engine P5, T1, J7:  x")).toMatchObject({ phases: ["5"], items: ["t1", "j7"] })
    expect(parse("P1 follow-up:  ivory rail").sentence).toBe("ivory rail")
    expect(parse("P4 + P5:  both -- did both").phases).toEqual(["4", "5"])
    expect(parse("WIP P3:  half").phases).toEqual(["3"])
    expect(parse("review-review P3:  x").phases).toEqual(["3"])
    expect(parse("P6a:  first half").phases).toEqual(["6"])
    // a decimal phase (epic `epic-engine` P39)
    expect(parse("epic-engine P39.1:  Notebook -- x")).toMatchObject({ epic: "epic-engine", phases: ["39.1"] })
    expect(parse("P11.1 + P12:  x").phases).toEqual(["11.1", "12"])
    expect(parse("Fix I3:  the label").items).toEqual(["i3"])
    expect(parse("review-review J2:  y").items).toEqual(["j2"])
    expect(parse("P052 fonts:  x")).toBe(null)
    expect(parse("Merge branch 'main' into review-review")).toBe(null)
  })

  test("finds the GitHub page from the remote, https or ssh", () => {
    expect(PlanCommits.commitBase("https://github.com/spell-app/spell-app.git", "github")).toBe(BASE)
    expect(PlanCommits.commitBase("git@github.com:spell-app/spell-app.git", "github")).toBe(BASE)
    expect(PlanCommits.commitBase("ssh://git@github.com/spell-app/spell-app", "github")).toBe(BASE)
    expect(PlanCommits.commitBase("https://gitlab.com/x/y.git", "github")).toBe(null)
    expect(PlanCommits.commitBase("git@git.acme.com:team/sub/app.git", "gitlab")).toBe(
      "https://git.acme.com/team/sub/app/-"
    )
  })

  test("a phase's commits after Done (else Goal), before Files and To review;  replaced by sha;  the repo on the page", () => {
    const plan = freshPlan()
    plan.addPhase("One", { goal: "<ul><li>g</li></ul>" })
    plan.setPhase(1, "active")
    plan.addItem("limit", "x")
    plan.updateStates()
    expect(plan.addCommit({ phase: 1 }, SHA, "built <it>", { base: BASE })).toBe("added")
    expect(kids(el(plan, "p1"))).toEqual([
      "field:goal",
      "epic-commit",
      "field:files",
      "field:verify",
      "field:to-review"
    ])
    expect(el(plan, "p1").querySelector("epic-commit")!.outerHTML).toBe(
      `<epic-commit sha="${SHA}">built &lt;it&gt;</epic-commit>`
    )
    expect(plan.page.getAttribute("repo")).toBe(BASE)
    plan.setPhase(1, "done", { done: "<ul><li>d</li></ul>" })
    expect(plan.addCommit({ phase: 1 }, SHA.slice(0, 7), "built it again")).toBe("replaced")
    expect(el(plan, "p1").querySelectorAll("epic-commit").length).toBe(1)
    expect(kids(el(plan, "p1")).slice(0, 3)).toEqual(["field:goal", "field:done", "epic-commit"])
    expect(plan.hasCommit({ phase: 1 }, SHA)).toBe(true)
    expect(problems(plan)).toEqual([])
  })

  test("an item's commits at the end, after its Original Discussion", () => {
    const plan = freshPlan()
    plan.addItem("issue", "plain")
    plan.addItem("issue", "detailed", { details: "<p>why</p>" })
    plan.addCommit({ item: "I1" }, SHA, "fixed it", { base: BASE })
    plan.addCommit({ item: "i2" }, SHA, "fixed it too")
    plan.setDetails("i2", "<p>rewritten</p>")
    // an issue made with no details has its title's words as its body (I209)
    expect(kids(el(plan, "i1"))).toEqual(["p", "epic-commit"])
    expect(kids(el(plan, "i2"))).toEqual(["p", "epic-original", "epic-commit"])
    expect(problems(plan)).toEqual([])
  })

  test("backfills from the doc's history, oldest first, once", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addPhase("Two")
    plan.addItem("issue", "bug")
    const log = [
      { sha: "c".repeat(40), subject: "Fix I1:  the bug" },
      { sha: "b".repeat(40), subject: "P1 follow-up:  more" },
      { sha: "a".repeat(40), subject: "P1:  One -- the first" },
      { sha: "d".repeat(40), subject: "P9:  no such phase" },
      { sha: "e".repeat(40), subject: "Merge branch 'main'" }
    ]
    const added = plan.backfillCommits(log, { base: BASE }).filter((entry) => !entry.log)
    expect(added.map((entry) => [entry.sha[0], entry.phase ?? entry.item])).toEqual([
      ["a", 1],
      ["b", 1],
      ["c", "i1"]
    ])
    expect(Array.from(el(plan, "p1").querySelectorAll("epic-commit"), (commit) => commit.textContent)).toEqual([
      "the first",
      "more"
    ])
    expect(plan.backfillCommits(log, { base: BASE })).toEqual([])
  })

  test("a phase by its name, not its number alone:  a renumbered phase and another epic's P<n> are left out (r17)", () => {
    const plan = freshPlan()
    for (const name of ["Spike", "Docs Pass", "Pile Drawing"]) plan.addPhase(name)
    const log = [
      { sha: "d".repeat(40), subject: "other-epic P3:  Pile Drawing -- another epic's" },
      { sha: "c".repeat(40), subject: "demo P3:  Docs Pass -- the old P3, before Pile Drawing went in" },
      { sha: "b".repeat(40), subject: "demo P3:  Pile Drawing -- today's P3" },
      { sha: "a".repeat(40), subject: "P1 follow-up:  more" }
    ]
    const added = plan.backfillCommits(log, { epic: "demo" })
    expect(added.filter((entry) => !entry.log).map((entry) => [entry.sha[0], entry.phase])).toEqual([
      ["a", 1],
      ["b", 3]
    ])
    // the Log:  the old P3's names the epic, so it's an entry, with no chips;  another epic's isn't
    expect(added.filter((entry) => entry.log).map((entry) => entry.sha[0])).toEqual(["a", "b", "c"])
  })

  test("the Log (epic-engine P52):  an entry per commit, its time, refs by phase id and item;  placed by time;  once", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addPhase("Two")
    plan.addItem("issue", "bug")
    plan.log("P1 active")
    const event = plan.findSection("log")!.lastElementChild!
    event.setAttribute("at", "2026-10-20T12:30-04:00")
    const PEER = "https://github.com/spell-app/spell-brand"
    const log = [
      { sha: "d".repeat(40), subject: "demo:  tidy, no phase", time: "2026-10-20T14:00:09-04:00" },
      { sha: "c".repeat(40), subject: "other-epic P1:  One -- another epic's", time: "2026-10-20T13:30:00-04:00" },
      {
        sha: "b".repeat(40),
        subject: "demo P2, I1:  Two -- in the brand",
        repo: PEER,
        time: "2026-10-20T13:00:00-04:00"
      },
      {
        sha: "a".repeat(40),
        subject: "demo P1:  One -- P1 active, the first",
        repo: BASE,
        time: "2026-10-20T12:00:00-04:00"
      }
    ]
    const added = plan.backfillCommits(log, { base: BASE, epic: "demo" })
    expect(added.filter((entry) => entry.log).map((entry) => entry.sha[0])).toEqual(["a", "b", "d"])
    const section = plan.findSection("log")!
    const lines = () =>
      Array.from(section.children, (line) =>
        line.localName === "epic-event"
          ? `event ${line.getAttribute("at")}`
          : [
              line.getAttribute("sha")![0],
              line.getAttribute("at"),
              line.getAttribute("refs"),
              line.getAttribute("repo"),
              line.textContent
            ].join(" | ")
      )
    const [one, two] = plan.phases
    expect(lines().slice(-4)).toEqual([
      `a | 2026-10-20T12:00-04:00 | ${one!.id} |  | P1 active, the first`,
      "event 2026-10-20T12:30-04:00",
      `b | 2026-10-20T13:00-04:00 | ${two!.id} i1 | ${PEER} | in the brand`,
      "d | 2026-10-20T14:00-04:00 |  |  | tidy, no phase"
    ])
    expect(plan.backfillCommits(log, { base: BASE, epic: "demo" })).toEqual([])
    expect(problems(plan)).toEqual([])
    // `epic log` and Actual Time read the review lines alone:  a commit's sentence is never one (`activeWindow()`)
    expect(plan.reviewLines().map((line) => line.text)).not.toContain("P1 active, the first")
    expect(plan.reviewLines().at(-1)).toEqual({ at: "2026-10-20 12:30", text: "P1 active" })
  })

  test("a child repo's commit links to its own repo;  the page's links the rest", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    const LANG = "https://github.com/spell-app/spell-parser"
    const log = [
      { sha: "b".repeat(40), subject: "P1:  One -- in spell-parser", repo: LANG },
      { sha: "a".repeat(40), subject: "P1:  One -- in the kit", repo: BASE }
    ]
    plan.backfillCommits(log, { base: BASE })
    expect(Array.from(el(plan, "p1").querySelectorAll("epic-commit"), (commit) => commit.getAttribute("repo"))).toEqual(
      [null, LANG]
    )
    expect(problems(plan)).toEqual([])
  })
})

////////////////
// ## Prompt, bedtime, future epics
////////////////

describe("PlanDoc prompt", () => {
  test("the Overview's <epic-prompt> (P14):  paragraphs, line breaks, escaped;  after the summary;  '' removes it", () => {
    const plan = freshPlan()
    plan.setPrompt("Update the template\n- make <h1> sticky\n\nAlso & more")
    const prompt = () => plan.overview.querySelector(":scope > epic-prompt")
    expect(prompt()!.innerHTML).toBe("<p>Update the template<br>- make &lt;h1&gt; sticky</p><p>Also &amp; more</p>")
    expect(prompt()!.previousElementSibling!.localName).toBe("epic-summary")
    plan.setPrompt("")
    expect(prompt()).toBeNull()
    plan.setPrompt("again")
    expect(prompt()!.textContent).toBe("again")
    expect(plan.overview.querySelectorAll(":scope > epic-prompt")).toHaveLength(1)
    expect(problems(plan)).toEqual([])
  })

  test('an older doc\'s `<blockquote slot="prompt">` becomes an <epic-prompt> where it stood', () => {
    const plan = freshPlan()
    plan.overview.querySelector(":scope > epic-summary")!.outerHTML = '<p slot="summary">S</p>'
    plan.overview
      .querySelector(':scope > [slot="summary"]')!
      .insertAdjacentHTML("afterend", '<blockquote slot="prompt"><p>old</p></blockquote>')
    plan.setPrompt("new")
    expect(plan.overview.querySelector('[slot="prompt"]')).toBeNull()
    expect(plan.overview.querySelector(":scope > epic-prompt")!.previousElementSibling!.getAttribute("slot")).toBe(
      "summary"
    )
    expect(problems(plan)).toEqual([])
  })
})

describe("PlanDoc bedtime", () => {
  test("start:  <epic-page bedtime>;  summary says what it runs;  done:  off, and it survives a re-read", () => {
    const plan = freshPlan()
    expect([plan.bedtime, plan.bedtimeRun, plan.summary().bedtime]).toEqual([false, null, null])
    plan.startBedtime("P3-P6")
    expect([plan.bedtime, plan.page.getAttribute("bedtime"), plan.summary().bedtime]).toEqual([true, "P3-P6", "P3-P6"])
    const again = PlanDoc.parse(plan.toString(), NOW, { person: PERSON })
    expect(again.finishBedtime()).toBe(true)
    expect([again.bedtime, again.summary().bedtime]).toEqual([false, null])
    expect(again.finishBedtime()).toBe(false)
  })
})

// epic `repo-split` J141:  `epic summarize`
describe("PlanDoc condense", () => {
  /** An item after a lot of back and forth:  text, unpicked and picked choices, More Details, replies, a status card. */
  function talkedOver() {
    const plan = freshPlan()
    plan.addItem("judgement", "templates", { details: "<p>one file each</p>" })
    plan.addMore("j1", "<p>more about it</p>")
    const pick =
      '<epic-reply from="Claude" at="2026-10-01 09:10"><p>or:</p><epic-choices chosen="B">' +
      '<epic-option letter="A" title="One"></epic-option><epic-option letter="B" title="Two"></epic-option>' +
      "</epic-choices></epic-reply>"
    plan.setDetails("j1", pick, { append: true })
    plan.setDetails("j1", '<epic-reply from="Owen" at="2026-10-01 09:12"><p>B, but shorter</p></epic-reply>', {
      append: true
    })
    plan.addStatus("j1", "Condense it.")
    return plan
  }

  test("the condensed text replaces what it showed;  the rest moves into one Original Discussion version", () => {
    const plan = talkedOver()
    expect(plan.condense("j1", "<p>Two files, short.</p><ul><li>open:  where they live</li></ul>")).toEqual({
      title: "templates",
      moved: 3
    })
    const item = el(plan, "j1")
    expect(kids(item)).toEqual(["p", "ul", "epic-choices", "epic-original"])
    expect(item.querySelector(":scope > epic-choices")!.getAttribute("chosen")).toBe("B")
    // More Details had already moved the text it replaced into the Original (I301):  the condense is the second version
    const versions = item.querySelectorAll(":scope > epic-original > epic-version")
    expect(versions.length).toBe(2)
    expect(versions[0]!.textContent).toMatch(/one file each/)
    expect(versions[1]!.textContent).toMatch(/more about it[\s\S]*B, but shorter/)
    // the status card, slotted, stays
    expect(item.querySelector(':scope > epic-status[slot="status"]')).not.toBeNull()
    expect(problems(plan)).toEqual([])
  })

  test("a question keeps the question as asked and its answer;  a second condense adds a dated version", () => {
    const plan = freshPlan()
    plan.addItem("question", "Which?", { details: "<p>Which browser?</p>" })
    plan.setDetails("q1", '<epic-reply from="Owen" at="2026-10-01 09:12"><p>Chrome, I think</p></epic-reply>', {
      append: true
    })
    plan.decide("q1", "Chrome")
    plan.condense("q1", "<p>Chrome first.</p>")
    expect(kids(el(plan, "q1"))).toEqual(["epic-question", "p", "epic-answer", "epic-original"])
    expect(el(plan, "q1").querySelector("epic-version")!.textContent).toMatch(/Chrome, I think/)
    plan.condense("q1", "<p>Chrome.</p>")
    expect(el(plan, "q1").querySelectorAll("epic-version").length).toBe(2)
    expect(problems(plan)).toEqual([])
  })

  test("refused for empty text, or an item with nothing to condense", () => {
    const plan = freshPlan()
    plan.addItem("todo", "bare")
    expect(() => plan.condense("t1", "  ")).toThrow(/T1:  the condensed text is empty/)
    expect(() => plan.condense("t1", "<p>x</p>")).toThrow(/T1:  nothing to condense/)
  })
})

describe("PlanDoc future epics (epic-future)", () => {
  test("makeFuture:  <epic-page future>, no branch or worktree;  promote plans it, a second time does nothing", () => {
    const plan = freshPlan()
    plan.makeFuture()
    expect(Markup.read(plan.page)).toMatchObject({ future: true })
    expect([plan.page.hasAttribute("branch"), plan.page.hasAttribute("worktree"), plan.summary().future]).toEqual([
      false,
      false,
      true
    ])
    plan.addItem("decision", "Main's code draws every doc")
    expect(plan.promote({ branch: "foo-bar", worktree: "/w/foo-bar" })).toBe(true)
    expect([plan.future, plan.page.getAttribute("branch"), plan.page.getAttribute("worktree")]).toEqual([
      false,
      "foo-bar",
      "/w/foo-bar"
    ])
    expect(el(plan, "q1")).not.toBeNull()
    expect(plan.promote({ branch: "x", worktree: "y" })).toBe(false)
  })

  test("its first phase plans it too", () => {
    const plan = freshPlan()
    plan.makeFuture()
    plan.addPhase("One", { symptom: "s", changes: "c" })
    expect(plan.future).toBe(false)
  })
})

////////////////
// ## Review inbox
////////////////

describe("PlanDoc review inbox", () => {
  /** Options A and B, B recommended. */
  const OPTIONS =
    '<epic-choices><epic-option letter="A" title="Keep folds"><p>a</p></epic-option>' +
    '<epic-option letter="B" title="Unfold it" recommended><p>b</p></epic-option></epic-choices>'

  /** A doc with one item of each kind, details where they matter. */
  function inboxPlan(person = PERSON) {
    const plan = freshPlan(NOW, person)
    plan.addItem("question", "which?", { details: `<p>why</p>${OPTIONS}` })
    plan.addItem("question", "no recommendation?", { details: "<p>talk</p>" })
    plan.addItem("judgement", "chose X")
    plan.addItem("limit", "slow")
    plan.addItem("test", "click it")
    return plan
  }

  /** Item `id`'s status. */
  function status(plan: PlanDoc, id: string) {
    return el(plan, id).getAttribute("status")
  }

  // epic `epic-engine` I230
  describe("a follow-up todo (Make Todo)", () => {
    /** The label of each `<epic-field>` on item `id`, and its words. */
    function fields(plan: PlanDoc, id: string) {
      return Array.from(el(plan, id).querySelectorAll(":scope > epic-field"), (field) => [
        field.getAttribute("label"),
        PlanMarkup.squeeze(field.textContent ?? "")
      ])
    }
    const NO_FIX = "No fix proposed yet: Claude proposes one before building."

    test("says the problem, from its source's text;  with no proposal, says so and tells the agent", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("question", "needs a file", { details: "<p>Nothing writes the metadata file.</p>" })
      expect(plan.applyMark({ id: "q1", action: "todo", note: "soon" }).did).toBe(
        'to todo T1:  no fix proposed yet, write one in its "Proposed fix" field'
      )
      expect(fields(plan, "t1")).toEqual([
        ["Problem", "Nothing writes the metadata file."],
        ["Proposed fix", NO_FIX]
      ])
      const text = PlanMarkup.squeeze(el(plan, "t1").textContent ?? "")
      expect(text.indexOf("Proposed fix")).toBeLessThan(text.indexOf("From Q1"))
      expect(el(plan, "t1").querySelector('a[href="#q1"]')!.textContent).toBe("Q1")
      expect(text).toContain("soon")
    })

    test("a title-only source:  its title is the problem", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("question", "just a title")
      plan.applyMark({ id: "q1", action: "todo" })
      expect(fields(plan, "t1")[0]).toEqual(["Problem", "just a title"])
    })

    test("the proposal:  a Net effect, the recommended option, Claude's reply offering a fix", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("question", "net", {
        details: "<p>Broken.</p><epic-net-effect><p>Writes the file on build.</p></epic-net-effect>"
      })
      plan.addItem("question", "options", { details: `<p>Which way.</p>${OPTIONS}` })
      plan.addItem("question", "replied", { details: "<p>Odd.</p>" })
      plan.setDetails(
        "q3",
        '<epic-reply agent="claude" from="o" at="2026-10-02 10:00"><p>We should cache it.</p></epic-reply>',
        {
          append: true
        }
      )
      for (const id of ["q1", "q2", "q3"]) expect(plan.applyMark({ id, action: "todo" }).did).toMatch(/^to todo T\d$/)
      expect(fields(plan, "t1")[1]).toEqual(["Proposed fix", "Writes the file on build."])
      expect(fields(plan, "t2")[1][1]).toMatch(/^[A-Z] · /)
      expect(fields(plan, "t3")[1]).toEqual(["Proposed fix", "We should cache it."])
    })

    test("is red until reviewed, queued or done;  a plain todo stays yellow;  the chip's calm works on it", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("question", "needs a file")
      plan.addItem("todo", "plain")
      plan.applyMark({ id: "q1", action: "todo" })
      expect(el(plan, "t2").hasAttribute("urgent")).toBe(true)
      expect(plan.itemState(el(plan, "t2"))).toBe("attention")
      expect(plan.itemState(el(plan, "t1"))).toBe("open")
      // a plain todo:  not urgent already;  --loud flags it red (T94)
      expect(plan.setCalm("t1", true)).toBeUndefined()
      expect(plan.setCalm("t2", true)).toBe("not urgent")
      expect(plan.itemState(el(plan, "t2"))).toBe("open")
      expect(plan.setCalm("t2", false)).toBe("urgent")
      plan.queue("t2", "P1")
      expect(plan.itemState(el(plan, "t2"))).toBe("scheduled")
      plan.setItem("t2", "done")
      expect(plan.itemState(el(plan, "t2"))).toBe("recent")
      plan.addItem("question", "second")
      plan.applyMark({ id: "q2", action: "todo" })
      plan.review("t3")
      expect(plan.itemState(el(plan, "t3"))).toBe("open")
    })
  })

  describe("Do this on an issue or a judgement call (I232)", () => {
    const stateOf = (plan: PlanDoc, id: string) => plan.itemState(el(plan, id))

    test("no todo is made:  it stays where it is, blue outlined even after review, Owen's note on it", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("issue", "needs a file", { details: "<p>Broken.</p>" })
      plan.applyMark({ id: "i1", action: "todo", note: "please do" })
      expect(plan.document.querySelectorAll('epic-item[id^="t"]').length).toBe(0)
      expect(el(plan, "i1").getAttribute("status")).toBe("open")
      expect(el(plan, "i1").hasAttribute("reviewed")).toBe(true)
      expect(stateOf(plan, "i1")).toBe("handed")
      expect(el(plan, "i1").querySelector('epic-reply[re="do this"]')!.textContent).toContain("please do")
    })

    test("the agent's instruction:  with no fix proposed, write one first;  with one, build it", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("issue", "none", { details: "<p>Broken.</p>" })
      plan.addItem("judgement", "has one", {
        details: '<p>Odd.</p><epic-field label="Proposed fix"><p>Cache it.</p></epic-field>'
      })
      const none = plan.applyMark({ id: "i1", action: "todo" })
      expect(none).toMatchObject({ applied: true })
      expect((none as { did: string }).did).toContain(
        'no fix proposed yet:  write one first, in I1\'s "Proposed fix" field'
      )
      const has = plan.applyMark({ id: "j1", action: "todo" }) as { did: string }
      expect(has.did).toContain("build its proposed fix")
      expect(has.did).toContain("(no todo)")
      expect(has.did).toContain("fixed")
    })

    test("fixed:  orange, open, on his review list;  Approve closes it;  Do this sends it back", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("issue", "needs a file", { details: "<p>Broken.</p>" })
      plan.applyMark({ id: "i1", action: "todo" })
      plan.addStatus("i1", "Fixing")
      plan.fixedForReview("i1", "Writes it now")
      expect(el(plan, "i1").getAttribute("status")).toBe("open")
      expect(stateOf(plan, "i1")).toBe("replied")
      expect(el(plan, "i1").hasAttribute("reviewed")).toBe(false)
      plan.applyMark({ id: "i1", action: "todo" })
      expect(stateOf(plan, "i1")).toBe("handed")
      plan.fixedForReview("i1")
      const accepted = plan.applyMark({ id: "i1", action: "approve" }) as { did: string }
      expect(accepted.did).toBe("approved:  closed (fix accepted)")
      expect(el(plan, "i1").getAttribute("status")).toBe("done")
      expect(el(plan, "i1").hasAttribute("urgent")).toBe(false)
      expect(el(plan, "i1").hasAttribute("fixed")).toBe(false)
    })

    test("Do this marked BEFORE the fix landed (I292):  it stays fixed, its card on top;  marked after:  sent back", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("issue", "needs a file", { details: "<p>Broken.</p>" })
      plan.addStatus("i1", "Fixing")
      plan.fixedForReview("i1", "Writes it now")
      const before = new Date(NOW.getTime() - 60_000).toISOString()
      const early = plan.applyMark({ id: "i1", action: "todo", at: before }) as { did: string }
      expect(early.did).toContain("already fixed since you marked it")
      expect(stateOf(plan, "i1")).toBe("replied")
      expect(el(plan, "i1").hasAttribute("fixed")).toBe(true)
      expect(el(plan, "i1").textContent).not.toContain("Go ahead")
      const after = new Date(NOW.getTime() + 60_000).toISOString()
      plan.applyMark({ id: "i1", action: "todo", at: after })
      expect(stateOf(plan, "i1")).toBe("handed")
      expect(el(plan, "i1").hasAttribute("fixed")).toBe(false)
    })

    test("an agent's `done` on a wanted one turns it orange, never closes it;  a plain issue's still closes", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("issue", "wanted")
      plan.addItem("issue", "plain")
      plan.applyMark({ id: "i1", action: "todo" })
      plan.addStatus("i1", "Fixing")
      expect(plan.finishWork("i1")).toMatchObject({ closed: false, fixed: true })
      expect(stateOf(plan, "i1")).toBe("replied")
      plan.addStatus("i2", "Fixing")
      expect(plan.finishWork("i2").closed).toBe(true)
    })

    test("a closed one reopens;  Approve before it's built:  no longer wanted;  fixed refuses a question", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("judgement", "a call")
      plan.addItem("issue", "second")
      plan.addItem("todo", "work")
      plan.setItem("j1", "done")
      plan.applyMark({ id: "j1", action: "todo" })
      expect(el(plan, "j1").getAttribute("status")).toBe("open")
      expect(stateOf(plan, "j1")).toBe("handed")
      plan.applyMark({ id: "i1", action: "todo" })
      plan.applyMark({ id: "i1", action: "approve" })
      expect(el(plan, "i1").hasAttribute("urgent")).toBe(false)
      expect(stateOf(plan, "i1")).not.toBe("attention")
      plan.addItem("question", "which way?")
      expect(() => plan.fixedForReview("q1")).toThrow(PlanDocError)
    })

    // epic `epic-engine` I446:  an agent that built requested T158 said `fixed`, was refused, and it stayed Underway
    test("fixed on a requested todo closes it, light orange, its Underway cards finished;  a plain todo's turns green", () => {
      const plan = freshPlan(NOW, PERSON)
      plan.addItem("todo", "asked for", { requested: true })
      plan.addItem("todo", "Claude's own")
      plan.addStatus("t1", "Taken up at once")
      plan.addStatus("t1", "Building it")
      expect(plan.fixedForReview("t1", "Built and merged")).toBe("asked for")
      expect(el(plan, "t1").getAttribute("status")).toBe("done")
      expect(el(plan, "t1").querySelector('epic-status[state="underway"]')).toBeNull()
      expect(el(plan, "t1").textContent).toContain("Built and merged")
      expect(el(plan, "t1").hasAttribute("fixed")).toBe(false)
      expect(stateOf(plan, "t1")).toBe("requested")
      expect(plan.fixedForReview("t2")).toBe("Claude's own")
      expect(el(plan, "t2").getAttribute("status")).toBe("done")
      expect(stateOf(plan, "t2")).toBe("recent")
      expect(() => plan.fixedForReview("t2")).toThrow(PlanDocError)
    })
  })

  test("describeItem:  an item, an Overview sub-section (Q14), or null", () => {
    const plan = inboxPlan()
    expect(plan.describeItem("J1")).toEqual({ id: "J1", kind: "judgement", status: "open", title: "chose X" })
    expect(plan.describeItem("o1")).toEqual({ id: "O1", kind: "overview", status: "open", title: "Structure" })
    expect(plan.describeItem("z9")).toBeNull()
  })

  // epic `airplane` P2:  notes on the phases and the summary
  test("describeItem:  a phase (its status) and the summary (its text) too;  a phase that isn't there:  null", () => {
    const plan = inboxPlan()
    plan.addPhase("Offline Pages")
    expect(plan.describeItem("P1")).toEqual({ id: "P1", kind: "phase", status: "todo", title: "Offline Pages" })
    expect(plan.describeItem("summary")).toEqual({
      id: "SUMMARY",
      kind: "summary",
      status: "open",
      title: "Two sentences: what this plan does, and why."
    })
    expect(plan.describeItem("p2")).toBeNull()
  })

  // epic `epic-engine` I181 (Owen, 2026-10-29:  "it's already a phase, you wouldn't make it a todo")
  test("a phase's marks:  approve noted;  its todo (Do this) a go-ahead, no todo made, a Noted card;  a kept note a reply in it", () => {
    const plan = inboxPlan()
    plan.addPhase("Offline Pages", { symptom: "pages stall", changes: "served locally" })
    plan.addPhaseUpdate(1, "<p>split the check out</p>")
    expect(plan.applyMark({ id: "p1", action: "approve" })).toEqual({ applied: true, did: "approved" })
    // a mark keyed by its old id (`P1`) still finds it
    expect(plan.applyMark({ id: "P1", action: "todo" }).did).toBe("go ahead:  build it")
    expect(plan.document.querySelector("#t2")).toBeNull()
    const phase = el(plan, "p1")
    const card = phase.querySelector(':scope > epic-status[slot="status"][state="noted"]')!
    expect(card.textContent).toContain("Go ahead:  Owen wants this phase built")
    // a phase's pick is its own option sets' (epic `epic-engine` P50):  none here
    expect(plan.applyMark({ id: "p1", action: "pick", pick: "A" })).toEqual({
      applied: false,
      left: "P1 has no option cards"
    })
    expect(plan.applyMark({ id: "p1", action: "revisit", when: "soon", note: "too big?" })).toMatchObject({
      applied: false,
      left: 'to talk over:  "too big?"'
    })
    plan.keepNote("p1", { note: "too big?", action: "revisit", when: "soon", at: "2026-10-01T09:10:00" })
    plan.keepNote("p1", { note: "too big?", action: "revisit", when: "soon", at: "2026-10-01T09:10:00" })
    expect(kids(phase).slice(0, 4)).toEqual(["field:symptom", "epic-reply", "field:changes", "epic-update"])
    const reply = phase.querySelector(":scope > epic-reply")!
    expect([reply.getAttribute("from"), reply.getAttribute("re"), reply.textContent]).toEqual([
      "Owen",
      "revisit soon",
      "too big?"
    ])
    expect(problems(plan)).toEqual([])
  })

  test("the summary's marks:  todo made, linking the Overview, a Noted card under the lede;  a kept note under it", () => {
    const plan = inboxPlan()
    expect(plan.applyMark({ id: "summary", action: "todo" }).did).toBe(
      'to todo T2:  no fix proposed yet, write one in its "Proposed fix" field'
    )
    const todo = el(plan, "t2")
    expect(todo.getAttribute("title")).toBe("Follow up:  the summary")
    expect(todo.querySelector('a[href="#overview"]')!.textContent).toBe("the summary")
    const summary = plan.overview.querySelector(":scope > epic-summary")!
    expect(summary.querySelector(':scope > epic-status[slot="status"][state="noted"]')).not.toBeNull()
    plan.keepNote("summary", { note: "say who it's for", action: "todo", at: "2026-10-01T09:10:00" })
    expect(plan.describeItem("summary")!.title).toBe("Two sentences: what this plan does, and why.")
    const reply = summary.querySelector(':scope > epic-reply[slot="notes"]')!
    expect([reply.getAttribute("from"), reply.getAttribute("re"), reply.textContent]).toEqual([
      "Owen",
      "todo",
      "say who it's for"
    ])
    expect(problems(plan)).toEqual([])
  })

  test("a new item from the page:  made as `add` makes one, the note its details, linked to what it's about", () => {
    const plan = inboxPlan()
    plan.addPhase("Offline Pages")
    const mark = {
      id: "new1",
      action: "new",
      kind: "question",
      title: "window or aisle?",
      note: "a long flight\n\nand a short one",
      near: "p1",
      at: "2026-10-01T09:00:00"
    }
    expect(plan.applyMark(mark)).toEqual({ applied: true, did: "made question Q3:  window or aisle?" })
    const made = el(plan, "q3")
    expect([made.getAttribute("title"), made.getAttribute("status")]).toEqual(["window or aisle?", "open"])
    expect(Array.from(made.querySelectorAll("epic-question p"), (p) => p.textContent)).toEqual([
      "a long flight",
      "and a short one",
      "About P1."
    ])
    expect(made.querySelector('a[href="#p-offline-pages"]')!.textContent).toBe("P1")
    const card = made.querySelector(':scope > epic-status[slot="status"]')!
    expect([card.getAttribute("state"), card.textContent]).toEqual([
      "noted",
      "Made from the page:  Owen's new question, written 2026-10-01 09:00."
    ])
    expect(plan.applyMark({ id: "new2", action: "new", kind: "todo", title: "pack", near: "summary" }).did).toBe(
      "made todo T2:  pack"
    )
    expect(el(plan, "t2").querySelector('a[href="#overview"]')!.textContent).toBe("the summary")
    expect(plan.applyMark({ id: "new3", action: "new", kind: "todo" })).toMatchObject({ applied: false, gone: true })
    const log = Array.from(plan.findSection("log")!.querySelectorAll("epic-event"), (event) => event.textContent)
    expect(log.slice(-2)).toEqual([
      "Q3 made from the page:  Owen's new question (NEW1)",
      "T2 made from the page:  Owen's new todo (NEW2)"
    ])
    expect(problems(plan)).toEqual([])
  })

  test("approve:  a question takes its recommended option;  none recommended:  left", () => {
    const plan = inboxPlan()
    expect(plan.applyMark({ id: "q1", action: "approve" })).toEqual({
      applied: true,
      did: "approved:  answered B · Unfold it (recommended)"
    })
    expect(Markup.read(el(plan, "q1"))).toMatchObject({
      status: "decided",
      answered: true,
      reviewed: "2026-10-01",
      reviewAs: "approve"
    })
    expect(el(plan, "q1").querySelector("epic-answer")!.getAttribute("title")).toBe("Unfold it")
    expect(el(plan, "q1").querySelector("epic-choices")!.getAttribute("chosen")).toBe("B")
    expect(plan.applyMark({ id: "q2", action: "approve" })).toMatchObject({ applied: false, left: /needs talk/ })
    expect(status(plan, "q2")).toBe("open")
  })

  test("approve:  a judgement call and a test close;  a limit is reviewed;  a closed item reviewed;  logged", () => {
    const plan = inboxPlan()
    expect(plan.applyMark({ id: "j1", action: "approve" }).did).toBe("approved:  closed (accepted)")
    expect(plan.applyMark({ id: "m1", action: "approve" }).did).toBe("approved:  closed (passed)")
    expect(plan.applyMark({ id: "t1", action: "approve" }).did).toBe("approved:  reviewed")
    expect(plan.applyMark({ id: "j1", action: "approve" }).did).toBe("approved:  reviewed")
    expect([status(plan, "j1"), status(plan, "m1"), status(plan, "t1")]).toEqual(["done", "done", "open"])
    const log = Array.from(plan.document.querySelectorAll("#log > epic-event"), (line) => line.textContent)
    expect(log.at(-1)).toBe("J1 approved:  reviewed")
  })

  test("pick, todo (with Owen's note);  revisit and details left;  a gone item flagged", () => {
    const plan = inboxPlan()
    expect(plan.applyMark({ id: "q1", action: "pick", pick: "A" }).did).toBe("Owen picked A:  Keep folds")
    expect(el(plan, "q1").querySelector("epic-answer")!.getAttribute("title")).toBe("Keep folds")
    expect(el(plan, "q1").getAttribute("review-as")).toBe("approve")
    expect(plan.applyMark({ id: "q1", action: "pick", pick: "C" })).toMatchObject({
      applied: false,
      left: "no option C"
    })
    expect(plan.applyMark({ id: "t1", action: "todo", note: "check perf" }).did).toBe(
      'to todo T2:  no fix proposed yet, write one in its "Proposed fix" field'
    )
    expect(PlanItem.titleOf(el(plan, "t2"))).toBe("Follow up:  slow")
    expect(el(plan, "t2").querySelector('a[href="#t1"]')!.textContent).toBe("T1")
    expect(el(plan, "t2").textContent).toContain("check perf")
    expect(el(plan, "t1").getAttribute("review-as")).toBe("todo")
    expect(plan.applyMark({ id: "q2", action: "revisit", when: "soon", note: "why?" })).toEqual({
      applied: false,
      left: 'to talk over:  "why?"'
    })
    expect(plan.applyMark({ id: "q2", action: "details" }).applied).toBe(false)
    expect(plan.applyMark({ id: "i9", action: "approve" })).toMatchObject({ applied: false, gone: true })
  })

  test("a revisit with a pick:  left to talk over, the question NOT answered", () => {
    const plan = inboxPlan()
    expect(plan.applyMark({ id: "q1", action: "revisit", when: "soon", note: "only epic pages?", pick: "A" })).toEqual({
      applied: false,
      left: 'to talk over:  picks A · Keep folds, asks:  "only epic pages?"'
    })
    expect([status(plan, "q1"), el(plan, "q1").querySelector("epic-choices")!.hasAttribute("chosen")]).toEqual([
      "open",
      false
    ])
    expect(plan.applyMark({ id: "q1", action: "revisit", when: "soon", note: "", pick: "C" }).left).toBe(
      "to talk over:  picks C (no such option card), no note"
    )
  })

  ////////////////
  // ### Picks anywhere (I8)
  ////////////////

  /** A reply of Claude's holding option cards `letters` (`X` -> `<epic-option letter="X" title="Option X">`). */
  function replyWith(...letters: string[]) {
    const options = letters.map((letter) => `<epic-option letter="${letter}" title="Option ${letter}"></epic-option>`)
    return `<epic-reply from="Claude" at="2026-10-01 09:20"><p>or:</p><epic-choices>${options.join("")}</epic-choices></epic-reply>`
  }

  /** The `chosen` of each of item `id`'s card sets, in page order (`null`:  none). */
  function chosen(plan: PlanDoc, id: string) {
    return PlanItem.choiceSets(el(plan, id)).map((set) => set.getAttribute("chosen"))
  }

  /** The latest log line. */
  function lastLog(plan: PlanDoc) {
    return Array.from(plan.document.querySelectorAll("#log > epic-event"), (line) => line.textContent).at(-1)
  }

  test("a pick on a judgement call APPROVES it with the option:  chosen, closed (accepted), the pick's line on its set (I153);  logged", () => {
    const plan = freshPlan()
    plan.addItem("judgement", "which store?", { details: `<p>weighed</p>${OPTIONS}` })
    expect(plan.applyMark({ id: "j1", action: "pick", pick: "A" })).toEqual({
      applied: true,
      did: "Owen picked A:  Keep folds;  approved:  closed (accepted)"
    })
    expect(Markup.read(el(plan, "j1"))).toMatchObject({ status: "done", reviewed: "2026-10-01", reviewAs: "approve" })
    expect(chosen(plan, "j1")).toEqual(["A"])
    expect(el(plan, "j1").hasAttribute("answered")).toBe(false)
    expect(pickLine(plan, "j1")).toBe(`2026-10-01 · recorded, the call accepted;  ${plan.nextStepWords()}`)
    expect(lastLog(plan)).toBe("J1 Owen picked A:  Keep folds;  approved:  closed (accepted)")
    expect(problems(plan)).toEqual([])
  })

  test("a pick on an issue or a limit approves it as approve does:  reviewed, not closed;  the option chosen", () => {
    const plan = freshPlan()
    plan.addItem("issue", "slow", { details: `<p>two fixes</p>${OPTIONS}` })
    expect(plan.applyMark({ id: "i1", action: "pick", pick: "B" }).did).toBe(
      "Owen picked B:  Unfold it;  approved:  reviewed"
    )
    expect([el(plan, "i1").getAttribute("status"), chosen(plan, "i1")]).toEqual(["open", ["B"]])
  })

  test("a pick in a reply:  THAT reply's cards chosen (`choices`, by position), recorded the same way", () => {
    const plan = freshPlan()
    plan.addItem("judgement", "which store?", { details: `<p>weighed</p>${OPTIONS}` })
    plan.setDetails("j1", replyWith("A", "B", "C"), { append: true })
    expect(plan.optionCards(el(plan, "j1"), 1).map((card) => card.letter)).toEqual(["A", "B", "C"])
    expect(plan.applyMark({ id: "j1", action: "pick", pick: "C", choices: 1 }).did).toBe(
      "Owen picked C:  Option C (a reply's options);  approved:  closed (accepted)"
    )
    expect(chosen(plan, "j1")).toEqual([null, "C"])
    expect(pickLine(plan, "j1")).toBe(`2026-10-01 · recorded, the call accepted;  ${plan.nextStepWords()}`)
    expect(problems(plan)).toEqual([])
  })

  test("a question picked from a reply's cards:  answered with it, that set chosen, no other", () => {
    const plan = freshPlan()
    plan.addItem("question", "which?", { details: `<p>why</p>${OPTIONS}` })
    plan.setDetails("q1", replyWith("A", "B", "C"), { append: true })
    plan.decide("q1", "Keep folds", { option: "A" })
    expect(chosen(plan, "q1")).toEqual(["A", null])
    expect(plan.applyMark({ id: "q1", action: "pick", pick: "C", choices: 1 }).did).toBe(
      "Owen picked C:  Option C (a reply's options)"
    )
    expect(el(plan, "q1").querySelector(":scope > epic-answer")!.getAttribute("title")).toBe("Option C")
    expect(chosen(plan, "q1")).toEqual([null, "C"])
    expect(problems(plan)).toEqual([])
  })

  test("two card sets in one item's text:  each picked by position;  none given, the item's own (an old mark)", () => {
    const plan = freshPlan()
    const second = OPTIONS.replace("Keep folds", "Inline").replace("Unfold it", "Linked")
    plan.addItem("judgement", "two calls", { details: `<p>first</p>${OPTIONS}<p>second</p>${second}` })
    expect(PlanItem.choiceSets(el(plan, "j1")).length).toBe(2)
    // two sets in one item's text:  valid (`flow`, P14)
    expect(problems(plan)).toEqual([])
    expect(plan.applyMark({ id: "j1", action: "pick", pick: "B", choices: 1 }).did).toMatch(/^Owen picked B:  Linked;/)
    expect(chosen(plan, "j1")).toEqual([null, "B"])
    // an old mark, `{ pick }` alone:  the item's own set, the first that's its child
    const other = freshPlan()
    other.addItem("judgement", "two calls", { details: `<p>first</p>${OPTIONS}<p>second</p>${second}` })
    expect(other.applyMark({ id: "j1", action: "pick", pick: "A" }).did).toMatch(/^Owen picked A:  Keep folds;/)
    expect(chosen(other, "j1")).toEqual(["A", null])
  })

  test("a question asking two card sets:  a pick in one never wipes the other's;  the answer names both (I88)", () => {
    const plan = freshPlan()
    const second = OPTIONS.replace("Keep folds", "Inline").replace("Unfold it", "Linked")
    plan.addItem("question", "reorder, and marks?", { details: `<p>reorder</p>${OPTIONS}<p>marks</p>${second}` })
    plan.applyMark({ id: "q1", action: "pick", pick: "B", choices: 0 })
    expect(plan.applyMark({ id: "q1", action: "pick", pick: "A", choices: 1 }).did).toBe("Owen picked A:  Inline")
    expect(chosen(plan, "q1")).toEqual(["B", "A"])
    const answer = () => el(plan, "q1").querySelector(":scope > epic-answer")!.getAttribute("title")
    expect(answer()).toBe("Unfold it;  Inline")
    // picked again in the first set:  the second's pick stays
    plan.applyMark({ id: "q1", action: "pick", pick: "A", choices: 0 })
    expect(chosen(plan, "q1")).toEqual(["A", "A"])
    expect(answer()).toBe("Keep folds;  Inline")
    // `epic decide --option` too
    plan.decide("q1", "Linked", { option: "B", choices: 1 })
    expect(chosen(plan, "q1")).toEqual(["A", "B"])
    expect(problems(plan)).toEqual([])
  })

  test("a pick names a set or an option the item hasn't:  left, nothing changed;  an Original's cards never count", () => {
    const plan = freshPlan()
    plan.addItem("judgement", "which store?", { details: `<p>weighed</p>${OPTIONS}` })
    expect(plan.applyMark({ id: "j1", action: "pick", pick: "A", choices: 3 })).toEqual({
      applied: false,
      left: "no option cards in card set 4:  can't pick A"
    })
    expect(plan.applyMark({ id: "j1", action: "pick", pick: "Q", choices: 0 }).left).toBe("no option Q in card set 1")
    plan.addItem("limit", "plain")
    expect(plan.applyMark({ id: "t1", action: "pick", pick: "A" }).left).toBe("no option cards:  can't pick A")
    // cards in an Original Discussion (a hand-kept version):  history, never a set a pick names
    el(plan, "j1").insertAdjacentHTML(
      "afterbegin",
      `<epic-original><epic-version>${OPTIONS}</epic-version></epic-original>`
    )
    expect([
      PlanItem.choiceSets(el(plan, "j1")).length,
      el(plan, "j1").querySelectorAll("epic-choices").length
    ]).toEqual([1, 2])
    expect(status(plan, "j1")).toBe("open")
  })

  test("a revisit carrying a reply's pick:  left, its option found in that set, its letter as the page shows it (I227)", () => {
    const plan = freshPlan()
    plan.addItem("judgement", "which store?", { details: `<p>weighed</p>${OPTIONS}` })
    plan.setDetails("j1", replyWith("A", "B", "C"), { append: true })
    expect(
      plan.applyMark({ id: "j1", action: "revisit", when: "soon", note: "why?", pick: "C", choices: 1 }).left
    ).toBe('to talk over:  picks C2 · Option C, asks:  "why?"')
  })

  test("an Overview sub-section's marks (Q14):  approve noted, todo made;  the rest left", () => {
    const plan = inboxPlan()
    expect(plan.applyMark({ id: "o1", action: "approve" })).toEqual({ applied: true, did: "approved" })
    expect(plan.applyMark({ id: "O1", action: "todo", note: "more on parts" }).did).toBe(
      'to todo T2:  no fix proposed yet, write one in its "Proposed fix" field'
    )
    expect(el(plan, "t2").querySelector('a[href="#o1"]')!.textContent).toBe("O1")
    expect(plan.applyMark({ id: "o1", action: "revisit", when: "soon" })).toMatchObject({ applied: false })
    plan.keepNote("o1", { note: "and the log?", action: "revisit", when: "soon", at: "2026-10-01T09:10:00" })
    plan.keepNote("o1", { note: "and the log?", action: "revisit", when: "soon", at: "2026-10-01T09:10:00" })
    expect(el(plan, "o1").querySelectorAll(":scope > p").length).toBe(2)
    expect(el(plan, "o1").lastElementChild!.textContent).toBe("Owen · 2026-10-01 09:10 · revisit soon:  and the log?")
    expect(problems(plan)).toEqual([])
  })

  test("setDetails:  replace (old text and cards into the Original Discussion) or append;  stamped", () => {
    const plan = inboxPlan()
    plan.decide("q1", "B", { option: "B" })
    plan.addCommit({ item: "q1" }, "abc1234", "did it")
    plan.setDetails("q1", `<p>new</p>${OPTIONS}`)
    expect(kids(el(plan, "q1"))).toEqual([
      "epic-question",
      "epic-choices",
      "epic-answer",
      "epic-original",
      "epic-commit"
    ])
    expect(el(plan, "q1").querySelector(":scope > epic-question")!.innerHTML).toBe("<p>new</p>")
    // the chosen letter stays chosen when the new options have it
    expect(el(plan, "q1").querySelector(":scope > epic-choices")!.getAttribute("chosen")).toBe("B")
    expect(el(plan, "q1").querySelector("epic-version")!.textContent).toContain("B · Unfold it (recommended), chosen")
    // an agent's old reply markup comes in as <epic-reply>, after the answer;  prose goes at the end of the text,
    // after its option cards (prose themselves since P14);  appended, never in an <epic-question>
    plan.setDetails(
      "q1",
      '<div class="plan-reply"><div class="plan-reply-title"><b>Claude</b> · <time>2026-10-01 09:20</time> · re:  "why?"</div><p>because</p></div>',
      { append: true }
    )
    plan.setDetails("q1", "<p>one more paragraph</p>", { append: true })
    expect(kids(el(plan, "q1"))).toEqual([
      "epic-question",
      "epic-choices",
      "p",
      "epic-answer",
      "epic-reply",
      "epic-original",
      "epic-commit"
    ])
    // Claude's reply, handed in as `from="Claude"`:  marked his, whose session wrote it its `from`
    expect(Markup.read(el(plan, "q1").querySelector("epic-reply")!)).toEqual({
      from: "Owen",
      agent: "claude",
      at: "2026-10-01 09:20",
      re: '"why?"'
    })
    plan.setDetails("t1", "<p>more</p>")
    // a change with no phase under way is labelled too (epic `epic-engine` I290)
    expect(el(plan, "t1").innerHTML).toBe('<span slot="title">slow <epic-update></epic-update></span><p>more</p>')
    expect(el(plan, "t1").getAttribute("changed")).toMatch(/^2026-10-01T09:05/)
    expect(problems(plan)).toEqual([])
  })

  ////////////////
  // ### A choice settled in conversation:  `choose()` (`epic choose`)
  ////////////////

  test("choose:  the LATEST set's option chosen, as the page's pick records it;  the outcome on the card and logged", () => {
    const plan = freshPlan()
    plan.addItem("judgement", "which store?", { details: `<p>weighed</p>${OPTIONS}` })
    plan.setDetails("j1", replyWith("A", "B", "C"), { append: true })
    const outcome = "Owen, 2026-10-01:  'option a';  built"
    expect(plan.choose("j1", "a", { outcome })).toBe(
      "Owen picked A:  Option A (a reply's options);  approved:  closed (accepted)"
    )
    expect(chosen(plan, "j1")).toEqual([null, "A"])
    expect(Markup.read(el(plan, "j1"))).toMatchObject({ status: "done", reviewed: "2026-10-01", reviewAs: "approve" })
    expect(pickLine(plan, "j1")).toBe(`2026-10-01 · recorded, the call accepted;  ${outcome}`)
    expect(lastLog(plan)).toBe(
      `J1 Owen picked A:  Option A (a reply's options);  approved:  closed (accepted);  settled in conversation:  ${outcome}`
    )
    expect(problems(plan)).toEqual([])
  })

  test("choose --set:  that set (from 1);  a question answered with the option, an issue reviewed and left open", () => {
    const plan = freshPlan()
    plan.addItem("question", "which?", { details: `<p>why</p>${OPTIONS}` })
    plan.setDetails("q1", replyWith("A", "B", "C"), { append: true })
    expect(plan.choose("q1", "B", { set: 1 })).toBe("Owen picked B:  Unfold it")
    expect(Markup.read(el(plan, "q1"))).toMatchObject({ status: "decided", answered: true, reviewAs: "approve" })
    expect(el(plan, "q1").querySelector(":scope > epic-answer")!.getAttribute("title")).toBe("Unfold it")
    expect(chosen(plan, "q1")).toEqual(["B", null])
    // no outcome:  the card says what happens next, as a page pick's does
    expect(pickLine(plan, "q1")).toBe(`2026-10-01 · recorded as the answer;  ${plan.nextStepWords()}`)
    plan.addItem("issue", "slow", { details: `<p>two fixes</p>${OPTIONS}` })
    expect(plan.choose("i1", "A")).toBe("Owen picked A:  Keep folds;  approved:  reviewed")
    expect([status(plan, "i1"), chosen(plan, "i1")]).toEqual(["open", ["A"]])
    expect(problems(plan)).toEqual([])
  })

  test("choose refuses an item with no cards, a set or option it hasn't, changing nothing", () => {
    const plan = freshPlan()
    plan.addItem("limit", "plain")
    plan.addItem("judgement", "which store?", { details: `<p>weighed</p>${OPTIONS}` })
    const before = plan.document.documentElement.outerHTML
    expect(() => plan.choose("t1", "A")).toThrow(new PlanDocError("T1 has no option cards to choose from"))
    expect(() => plan.choose("j1", "A", { set: 2 })).toThrow(
      new PlanDocError("J1 has no card set 2:  it has 1 (--set 1 to 1)")
    )
    expect(() => plan.choose("j1", "Q")).toThrow(new PlanDocError("J1:  no option Q in card set 1"))
    expect(() => plan.choose("j9", "A")).toThrow(PlanDocError)
    expect(plan.document.documentElement.outerHTML).toBe(before)
  })

  // epic `epic-friend` P2:  what a person writes names them;  Claude's replies name whose session wrote them
  test("NAMES:  Ana's note, pick and test run name her;  Claude's reply handed in is marked his, from Ana's session", () => {
    const plan = inboxPlan("Ana")
    plan.setDetails("t1", '<epic-reply from="Claude" at="2026-10-01 09:20"><p>a</p></epic-reply>', { append: true })
    plan.keepNote("t1", { action: "revisit", when: "soon", note: "why?", at: "2026-10-01T09:10:00" })
    expect(Array.from(el(plan, "t1").querySelectorAll("epic-reply"), (reply) => Markup.read(reply))).toEqual([
      { from: "Ana", at: "2026-10-01 09:10", re: "revisit soon" },
      { from: "Ana", agent: "claude", at: "2026-10-01 09:20" }
    ])
    expect(plan.applyMark({ id: "q1", action: "pick", pick: "A" }).did).toBe("Ana picked A:  Keep folds")
    expect(plan.applyMark({ id: "m1", action: "test", result: "passed" }).did).toBe("passed (Ana's run)")
    expect(plan.applyMark({ id: "j1", action: "drop" }).did).toBe("canceled:  dropped by Ana in review")
    expect(problems(plan)).toEqual([])
  })

  // epic `epic-friend` P10:  any agent's words say which agent wrote them
  test("AGENTS:  Bob's Codex's status card and hand-written replies (`from` Claude or Codex) stamped `agent=\"codex\"`", () => {
    const plan = PlanDoc.parse(readFileSync(join(FIXTURES, "epic-plan.html"), "utf8"), NOW, {
      person: "Bob",
      agent: "codex"
    })
    plan.addItem("limit", "slow")
    plan.addStatus("t1", "On it.")
    plan.setDetails(
      "t1",
      '<epic-reply from="Claude" at="2026-10-01 09:20"><p>a</p></epic-reply>' +
        '<epic-reply from="Codex" at="2026-10-01 09:21"><p>b</p></epic-reply>' +
        '<epic-reply from="Ana" at="2026-10-01 09:22"><p>c</p></epic-reply>',
      { append: true }
    )
    expect(Markup.read(el(plan, "t1").querySelector("epic-status")!)).toMatchObject({ from: "Bob", agent: "codex" })
    expect(Array.from(el(plan, "t1").querySelectorAll("epic-reply"), (reply) => Markup.read(reply))).toEqual([
      { from: "Bob", agent: "codex", at: "2026-10-01 09:20" },
      { from: "Bob", agent: "codex", at: "2026-10-01 09:21" },
      { from: "Ana", at: "2026-10-01 09:22" }
    ])
    expect(problems(plan)).toEqual([])
  })

  test("keepNote:  Owen's note as his reply, before Claude's answer to it;  once", () => {
    const plan = inboxPlan()
    plan.setDetails("t1", '<epic-reply from="Claude" at="2026-10-01 09:20"><p>a</p></epic-reply>', { append: true })
    const mark = { action: "revisit", when: "soon", note: "why not B?\nreally", at: "2026-10-01T09:10:00" }
    plan.keepNote("t1", mark)
    plan.keepNote("t1", mark)
    const replies = Array.from(el(plan, "t1").querySelectorAll("epic-reply"))
    expect(replies.map((reply) => Markup.read(reply))).toEqual([
      { from: "Owen", at: "2026-10-01 09:10", re: "revisit soon" },
      { from: "Owen", agent: "claude", at: "2026-10-01 09:20" }
    ])
    expect(replies[0]!.querySelector("p")!.textContent).toBe("why not B?\nreally")
  })

  test("details --more:  an <epic-more> IN PLACE of the unclear text (I301), the text into the Original;  again replaces it", () => {
    const plan = freshPlan()
    plan.addItem("issue", "it breaks", { details: "<p>what breaks</p>" })
    plan.keepNote("i1", { note: "why?", action: "revisit", when: "soon" })
    plan.addMore("i1", "<p>more about it</p>")
    expect(kids(el(plan, "i1"))).toEqual(["epic-more", "epic-reply", "epic-original"])
    expect(el(plan, "i1").querySelector("epic-original")!.textContent).toContain("what breaks")
    plan.addMore("i1", "<p>even more</p>")
    expect(kids(el(plan, "i1"))).toEqual(["epic-more", "epic-reply", "epic-original"])
    expect(el(plan, "i1").querySelector("epic-more")!.textContent).toBe("even more")
    expect(el(plan, "i1").querySelector("epic-original")!.textContent).toContain("more about it")
    plan.addItem("question", "which?", { details: `<p>why</p>${OPTIONS}` })
    plan.addMore("q1", "<p>more</p>")
    plan.decide("q1", "Unfold", { option: "B" })
    expect(kids(el(plan, "q1"))).toEqual(["epic-question", "epic-choices", "epic-answer", "epic-more"])
    expect(problems(plan)).toEqual([])
  })

  test("details --more drops the given body for good, keeps Owen's quoted words and the item's cards (I301)", () => {
    const plan = freshPlan()
    plan.addItem("issue", "bare")
    expect(el(plan, "i1").querySelector("[data-title-body]")).toBeTruthy()
    plan.addMore("i1", "<p>clear now</p>")
    expect(el(plan, "i1").querySelector("[data-title-body]")).toBeNull()
    expect(el(plan, "i1").querySelector("epic-original")).toBeNull()
    expect(el(plan, "i1").textContent).not.toContain("What it says on the tin")
    plan.addItem("issue", "quoted", {
      details:
        "<p>Owen, 2026-11-15:  “the pill is wrong”</p><p>Claude's muddled reading</p>" +
        "<epic-net-effect><ul><li>it changes</li></ul></epic-net-effect>"
    })
    plan.addMore("i2", "<p>what it means</p>")
    expect(kids(el(plan, "i2"))).toEqual(["p", "epic-net-effect", "epic-more", "epic-original"])
    expect(el(plan, "i2").querySelector(":scope > p")!.textContent).toContain("the pill is wrong")
    expect(el(plan, "i2").querySelector("epic-original")!.textContent).toContain("muddled reading")
    expect(problems(plan)).toEqual([])
  })

  test("Owen's note asking for More Details is kept ABOVE Claude's card, which answers it (epic `epic-engine` P27);  a later revisit after it", () => {
    const plan = freshPlan()
    plan.addItem("judgement", "a call", { details: "<p>the call</p>" })
    plan.addMore("j1", "<p>more about it</p>")
    plan.keepNote("j1", { note: "need more detail", action: "revisit", when: "now", at: "2026-10-01T09:10:00" })
    expect(kids(el(plan, "j1"))).toEqual(["epic-reply", "epic-more", "epic-original"])
    plan.keepNote("j1", { note: "and why?", action: "revisit", when: "soon", at: "2026-10-01T09:30:00" })
    expect(kids(el(plan, "j1"))).toEqual(["epic-reply", "epic-more", "epic-reply", "epic-original"])
    plan.addItem("issue", "it breaks", { details: "<p>what breaks</p>" })
    plan.addMore("i1", "<p>more</p>")
    plan.keepNote("i1", { note: "details please", action: "details", at: "2026-10-01T09:10:00" })
    expect(kids(el(plan, "i1"))).toEqual(["epic-reply", "epic-more", "epic-original"])
    expect(problems(plan)).toEqual([])
  })
})

describe("PlanDoc status cards (P13)", () => {
  /** When the work lands:  14 minutes after `NOW`. */
  const LATER = new Date(2026, 9, 1, 9, 19)

  /** Options A and B, B recommended. */
  const OPTIONS =
    '<epic-choices><epic-option letter="A" title="Keep folds"><p>a</p></epic-option>' +
    '<epic-option letter="B" title="Unfold it" recommended><p>b</p></epic-option></epic-choices>'

  /**
   * `element`'s status cards, as data plus their reading and summary text;  whose session wrote each (`from`) and
   * which agent (`agent`) left out:  their own tests say
   */
  function cards(element: Element) {
    return Array.from(element.querySelectorAll(":scope > epic-status"), (card) => ({
      ...withoutWho(Markup.read<"epic-status">(card)),
      slot: card.getAttribute("slot"),
      reading: Array.from(card.querySelectorAll(":scope > :not([slot])"), (block) => block.outerHTML).join(""),
      summary: Array.from(card.querySelectorAll(':scope > [slot="summary"]'), (block) => block.outerHTML).join("")
    }))
  }

  /** `data` without its `from` and `agent`. */
  function withoutWho<T extends { from?: string; agent?: string }>({
    from: _from,
    agent: _agent,
    ...data
  }: T): Omit<T, "from" | "agent"> {
    return data
  }

  test("a card names WHOSE SESSION wrote it (`from`, epic `epic-friend` P2):  the doc's person", () => {
    const plan = freshPlan(NOW, "Ana")
    plan.addItem("judgement", "templates", { details: "<p>one file each</p>" })
    plan.addStatus("j1", "Weigh it.")
    plan.noteStatus("j1", "Recorded.")
    expect(Array.from(el(plan, "j1").querySelectorAll("epic-status"), (card) => card.getAttribute("from"))).toEqual([
      "Ana"
    ])
    expect(problems(plan)).toEqual([])
  })

  test("underway:  a slotted orange card, stamped now, the reading in a <p>;  a later mark adds a second;  valid", () => {
    const plan = freshPlan()
    plan.addItem("judgement", "templates", { details: "<p>one file each</p>" })
    expect(plan.addStatus("j1", "Weigh one JSON file against a file each, and answer here.")).toBe("templates")
    plan.addStatus("J1", "Say which <code>.template</code> names change.")
    expect(cards(el(plan, "j1"))).toEqual([
      {
        state: "underway",
        at: "2026-10-01 09:05",
        slot: "status",
        reading: "<p>Weigh one JSON file against a file each, and answer here.</p>",
        summary: ""
      },
      {
        state: "underway",
        at: "2026-10-01 09:05",
        slot: "status",
        reading: "<p>Say which <code>.template</code> names change.</p>",
        summary: ""
      }
    ])
    // slotted:  never in the item's text, nor in the way of its order
    expect(kids(el(plan, "j1"))).toEqual(["p"])
    expect(el(plan, "j1").getAttribute("changed")).toMatch(/^2026-10-01T09:05/)
    expect(el(plan, "j1").querySelector('[slot="title"] > epic-update')).toBeNull()
    expect(problems(plan)).toEqual([])
  })

  test("done:  EVERY underway card turns violet (I355), `done-at` stamped, the reading kept, the summary under the latest", () => {
    const first = freshPlan()
    first.addItem("issue", "it breaks")
    first.addStatus("i1", "Find what breaks.")
    first.addStatus("i1", "Fix it, with a test.")
    const plan = PlanDoc.parse(first.toString(), LATER)
    plan.finishStatus("i1", "Fixed;  <b>one</b> test skipped:  it needs a browser.")
    expect(cards(el(plan, "i1"))).toEqual([
      {
        state: "done",
        at: "2026-10-01 09:05",
        doneAt: "2026-10-01 09:19",
        slot: "status",
        reading: "<p>Find what breaks.</p>",
        summary: ""
      },
      {
        state: "done",
        at: "2026-10-01 09:05",
        doneAt: "2026-10-01 09:19",
        slot: "status",
        reading: "<p>Fix it, with a test.</p>",
        summary: '<p slot="summary">Fixed;  <b>one</b> test skipped:  it needs a browser.</p>'
      }
    ])
    expect(() => plan.finishStatus("i1")).toThrow(/I1 has no underway status card/)
    expect(problems(plan)).toEqual([])
  })

  test("born done (`state: done`):  `at` alone;  blocks stay blocks, inline runs between them in a <p>;  no text:  refused", () => {
    const plan = freshPlan()
    plan.addItem("limit", "slow")
    plan.addStatus("t1", "Noted:<ul><li>a &lt; b</li></ul>then more", { state: "done" })
    expect(cards(el(plan, "t1"))).toEqual([
      {
        state: "done",
        at: "2026-10-01 09:05",
        slot: "status",
        reading: "<p>Noted:</p><ul><li>a &lt; b</li></ul><p>then more</p>",
        summary: ""
      }
    ])
    expect(() => plan.addStatus("t1", "  ")).toThrow(/needs a reading/)
    expect(() => plan.addStatus("z9", "x")).toThrow(PlanDocError)
  })

  test("an Overview sub-section takes cards too (Q14);  a rewrite of an item's details keeps its cards", () => {
    const plan = freshPlan()
    expect(plan.addStatus("o1", "Say more on parts.")).toBe("Structure")
    plan.finishStatus("O1")
    expect(cards(el(plan, "o1")).map((card) => card.state)).toEqual(["done"])
    plan.addItem("issue", "it breaks", { details: "<p>what</p>" })
    plan.addStatus("i1", "Rewrite it.")
    plan.setDetails("i1", "<p>rewritten</p>")
    expect([kids(el(plan, "i1")), cards(el(plan, "i1")).length]).toEqual([["p", "epic-original"], 1])
    expect(el(plan, "i1").querySelector("epic-original")!.textContent).not.toContain("Rewrite it.")
    expect(problems(plan)).toEqual([])
  })

  test("inbox apply's marks (Q19):  a todo gets a card born NOTED, saying what was recorded and what comes next;  a pick (I153) and an approval none", () => {
    const plan = freshPlan()
    plan.addItem("question", "which?", { details: `<p>why</p>${OPTIONS}` })
    plan.addItem("question", "and this?", { details: `<p>why</p>${OPTIONS}` })
    plan.addItem("limit", "slow")
    plan.applyMark({ id: "q1", action: "pick", pick: "A" })
    plan.applyMark({ id: "q2", action: "approve" })
    plan.applyMark({ id: "t1", action: "todo", note: "check perf" })
    plan.applyMark({ id: "o1", action: "todo" })
    expect([el(plan, "q1"), el(plan, "t1"), el(plan, "o1")].map((element) => cards(element))).toEqual([
      [],
      [
        {
          state: "noted",
          at: "2026-10-01 09:05",
          slot: "status",
          reading: '<p>Made todo <a href="#t2">T2</a> to follow this up.</p>',
          summary: ""
        }
      ],
      [
        {
          state: "noted",
          at: "2026-10-01 09:05",
          slot: "status",
          reading: '<p>Made todo <a href="#t3">T3</a> to follow this up.</p>',
          summary: ""
        }
      ]
    ])
    expect(cards(el(plan, "q2"))).toEqual([])
    expect(problems(plan)).toEqual([])
  })

  test("noted (Owen, 2026-10-10):  an underway card turns NOTED, what was recorded its summary;  none, one born noted", () => {
    const plan = freshPlan()
    plan.addItem("limit", "slow")
    plan.addItem("issue", "fast")
    plan.addStatus("t1", "Weigh it.")
    plan.noteStatus("t1", "Recorded:  keep it as is")
    plan.noteStatus("i1", "Recorded:  later")
    expect([cards(el(plan, "t1")), cards(el(plan, "i1"))]).toEqual([
      [
        {
          state: "noted",
          at: "2026-10-01 09:05",
          doneAt: "2026-10-01 09:05",
          slot: "status",
          reading: "<p>Weigh it.</p>",
          summary: '<p slot="summary">Recorded:  keep it as is</p>'
        }
      ],
      [{ state: "noted", at: "2026-10-01 09:05", slot: "status", reading: "<p>Recorded:  later</p>", summary: "" }]
    ])
    expect(() => plan.finishStatus("t1")).toThrow(/epic update <name>#t1 noted/)
    expect(problems(plan)).toEqual([])
  })

  test("finishWork (I148):  an open issue or todo CLOSES with its Done card, logged, taken in the active phase;  the rest keep their status", () => {
    const plan = freshPlan()
    plan.addPhase("Build It")
    plan.setPhase(plan.phases.length, "active")
    const active = plan.phaseElements.at(-1)!.id
    plan.addItem("issue", "it breaks")
    plan.addItem("todo", "build it")
    plan.addItem("limit", "slow")
    plan.addItem("judgement", "one file each")
    plan.addItem("question", "which?")
    plan.addItem("test", "it shows")
    plan.addItem("issue", "closed already")
    plan.setItem("i2", "done")
    const ids = ["i1", "t1", "t2", "j1", "q1", "m1", "i2", "o1"]
    for (const id of ids) plan.addStatus(id, "Do it.")
    const closed = ids.map((id) => plan.finishWork(id).closed)
    expect(closed).toEqual([true, true, false, false, false, false, false, false])
    expect(ids.slice(0, 7).map((id) => el(plan, id).getAttribute("status"))).toEqual([
      "done",
      "done",
      "open",
      "open",
      "open",
      "open",
      "done"
    ])
    expect(["i1", "t1"].map((id) => el(plan, id).getAttribute("taken-in"))).toEqual([active, active])
    expect(ids.map((id) => cards(el(plan, id)).at(-1)!.state)).toEqual(Array(ids.length).fill("done"))
    const log = Array.from(plan.document.querySelectorAll("#log > epic-event"), (event) => event.textContent)
    // an issue Claude found is grey once fixed (T143)
    expect(log.slice(-2)).toEqual(["I1 fixed, grey (found by Claude):  it breaks", "T1 closed:  build it"])
    plan.updateStates()
    expect(["i1", "t1"].map((id) => el(plan, id).getAttribute("state"))).toEqual(["handled", "recent"])
    // closed, a second done:  its summary goes under the Done card, nothing reopens (I355)
    expect(plan.finishWork("i1", "and more").closed).toBe(false)
    expect(cards(el(plan, "i1")).at(-1)!.summary).toBe('<p slot="summary">and more</p>')
    expect(problems(plan)).toEqual([])
  })

  describe("finished, never left blue (epic-engine I355)", () => {
    /** An item with a "Taken up at once" card and then the agent's own, both underway:  codemirror's I8. */
    function takenUp(plan: PlanDoc, kind: "issue" | "todo" | "judgement", title: string): string {
      const id = plan.addItem(kind, title)
      plan.addStatus(id, "Taken up at once:  agent x is on it.")
      plan.addStatus(id, "Building it.")
      return id
    }

    /** Each status card's state, and the item's own after the edit's whole-doc pass. */
    function after(plan: PlanDoc, id: string) {
      plan.updateStates()
      return { cards: cards(el(plan, id)).map((card) => card.state), state: el(plan, id).getAttribute("state") }
    }

    test("done (`epic update ... done`):  both cards done, the item green;  an issue Claude found, grey (T143)", () => {
      const plan = freshPlan()
      const id = takenUp(plan, "issue", "it breaks")
      const todo = takenUp(plan, "todo", "build it")
      plan.finishWork(id, "fixed")
      plan.finishWork(todo, "built")
      expect(after(plan, id)).toEqual({ cards: ["done", "done"], state: "handled" })
      expect(after(plan, todo)).toEqual({ cards: ["done", "done"], state: "recent" })
    })

    test("fixed for review:  both cards done, the item orange", () => {
      const plan = freshPlan()
      const id = takenUp(plan, "judgement", "which way")
      plan.fixedForReview(id, "fixed")
      expect(after(plan, id)).toEqual({ cards: ["done", "done"], state: "replied" })
    })

    test("noted:  both cards noted", () => {
      const plan = freshPlan()
      const id = takenUp(plan, "judgement", "which")
      plan.noteStatus(id, "recorded")
      expect(after(plan, id).cards).toEqual(["noted", "noted"])
    })

    test("closed (`epic close`, a phase closing it, an approve):  done, and a later done's summary lands", () => {
      const plan = freshPlan()
      const id = takenUp(plan, "todo", "build it")
      plan.setItem(id, "done")
      expect(after(plan, id)).toEqual({ cards: ["done", "done"], state: "recent" })
      plan.finishStatus(id, "built")
      expect(cards(el(plan, id)).at(-1)!.summary).toBe('<p slot="summary">built</p>')
    })

    test("canceled (`epic cancel`, `epic complete`):  noted, the item grey", () => {
      const plan = freshPlan()
      const id = takenUp(plan, "issue", "moot")
      plan.setItem(id, "canceled")
      expect(after(plan, id)).toEqual({ cards: ["noted", "noted"], state: "old" })
    })

    test("obsolete (`epic close --why`):  refused while underway, as before", () => {
      const plan = freshPlan()
      const id = takenUp(plan, "issue", "moot")
      expect(plan.closeRefusal(id)).toBe("being worked on")
    })

    test("reopened and taken up again:  blue once more, its new card underway", () => {
      const plan = freshPlan()
      const id = takenUp(plan, "todo", "build it")
      plan.setItem(id, "done")
      plan.addStatus(id, "Again.")
      expect(after(plan, id)).toEqual({ cards: ["done", "done", "underway"], state: "progress" })
    })
  })

  test("what comes next, for a Noted card:  the first phase still to do;  none, a phase to take it up", () => {
    const plan = freshPlan()
    for (const phase of plan.phases) plan.setPhase(phase.n, "done")
    expect(plan.nextStepWords()).toBe("waiting for a phase to take it up")
    plan.addPhase("Build It")
    const n = plan.phases.length
    expect(plan.nextStepWords()).toBe(`waiting for the next phase, P${n} · Build It`)
  })

  test("keepPick():  a pick Claude finished without applying is CHOSEN, its line on the set;  a set chosen since wins", () => {
    const plan = freshPlan()
    const chosen = (_plan: PlanDoc, id: string) =>
      PlanItem.choiceSets(el(plan, id)).map((set) => set.getAttribute("chosen"))
    plan.addItem("question", "which?", { details: `<p>why</p>${OPTIONS}` })
    plan.addItem("judgement", "which store?", { details: `<p>weighed</p>${OPTIONS}` })
    expect(plan.keepPick("q1", { pick: "B" })).toBe("Owen picked B:  Unfold it (kept from the revisit)")
    expect([chosen(plan, "q1"), el(plan, "q1").getAttribute("status")]).toEqual([["B"], "open"])
    expect(pickLine(plan, "q1")).toBe(`2026-10-01 · recorded after the talk;  ${plan.nextStepWords()}`)
    plan.decide("q1", "Keep folds", { option: "A" })
    expect(plan.keepPick("q1", { pick: "B" })).toBeUndefined()
    expect(chosen(plan, "q1")).toEqual(["A"])
    expect(plan.keepPick("j1", { pick: "Z" })).toBeUndefined()
    expect(plan.keepPick("j9", { pick: "A" })).toBeUndefined()
    expect(chosen(plan, "j1")).toEqual([null])
  })
})

describe("PlanDoc original discussion (I7)", () => {
  /** Options A and B, B recommended, after a paragraph with an id. */
  const CARDS =
    '<p id="why">why it matters</p>' +
    '<epic-choices><epic-option letter="A" title="Keep"><p>a</p></epic-option>' +
    '<epic-option letter="B" title="Drop" recommended><p>b</p></epic-option></epic-choices>'

  /** A doc with question Q1 (`CARDS`) and limit T1 (no details). */
  function plan() {
    const doc = freshPlan()
    doc.addItem("question", "which?", { details: CARDS })
    doc.addItem("limit", "slow")
    return doc
  }

  /** Item `id`'s versions:  `[asOf, text]` each. */
  function versions(doc: PlanDoc, id: string) {
    return Array.from(el(doc, id).querySelectorAll("epic-original > epic-version"), (v) => [
      v.getAttribute("as-of"),
      v.textContent
    ])
  }

  test("first replace:  the text and its cards into an <epic-original>, as prose;  ids renamed", () => {
    const doc = plan()
    doc.setDetails("q1", '<p id="why">rewritten</p>')
    // the new question as asked, in its <epic-question>;  the one it replaced kept as it was, in the version (P14)
    expect(kids(el(doc, "q1"))).toEqual(["epic-question", "epic-original"])
    expect(versions(doc, "q1")).toEqual([[null, "why it mattersChoicesA · KeepaB · Drop (recommended)b"]])
    expect(el(doc, "q1").querySelector("epic-version > epic-question")!.textContent).toBe("why it matters")
    expect(doc.document.querySelectorAll("#why").length).toBe(1)
    expect(el(doc, "q1").querySelector("epic-version [data-original-id='why']")!.textContent).toBe("why it matters")
    // its options are history:  never read, never chosen
    expect(doc.optionCards(doc.item("q1"))).toEqual([])
    expect(() => doc.chooseOption(doc.item("q1"), "B")).toThrow(PlanDocError)
    const [item] = doc.reviewSections({ filter: "all" })[0]!.items
    expect([item!.details, item!.recommendation]).toEqual(["rewritten", null])
    expect(item!.original).toBe("why it mattersChoicesA · KeepaB · Drop (recommended)b")
    expect(problems(doc)).toEqual([])
    expect(doc.check()).toEqual([])
  })

  test("second replace:  dated, in order;  the same text again is kept once", () => {
    const doc = plan()
    doc.setDetails("q1", "<p>second</p>")
    doc.now = new Date(2026, 9, 4, 20, 49)
    doc.setDetails("q1", "<p>third</p>")
    doc.setDetails("q1", "<p>third</p>")
    doc.setDetails("q1", "<p>third</p>")
    expect(versions(doc, "q1").map(([asOf]) => asOf)).toEqual([null, "2026-10-04 20:49", "2026-10-04 20:49"])
    expect(
      versions(doc, "q1")
        .map(([, text]) => text)
        .slice(1)
    ).toEqual(["second", "third"])
  })

  test("append moves nothing;  an empty item gets no Original Discussion;  a link inside it is history", () => {
    const doc = plan()
    doc.setDetails("q1", '<epic-reply from="Claude">re</epic-reply>', { append: true })
    expect(el(doc, "q1").querySelector("epic-original")).toBeNull()
    doc.setDetails("t1", '<p><a href="#gone">old link</a></p>')
    expect(el(doc, "t1").querySelector("epic-original")).toBeNull()
    doc.setDetails("t1", "<p>new</p>")
    expect(doc.check()).toEqual([])
  })

  test("restoreOriginal:  as first written, then dated in order;  old-markup history too;  commits and the answer left out", () => {
    const doc = plan()
    expect(doc.restoreOriginal("t1", "<p>as first asked</p>")).toBe("added")
    expect(doc.restoreOriginal("t1", "<p>later</p>", { asOf: "2026-10-03 10:00" })).toBe("added")
    expect(doc.restoreOriginal("t1", "<p>between</p>", { asOf: "2026-10-02 09:00" })).toBe("added")
    expect(doc.restoreOriginal("t1", "<p>later</p>", { asOf: "2026-10-04 11:00" })).toBe("unchanged")
    expect(doc.restoreOriginal("t1", "  ")).toBe("empty")
    expect(versions(doc, "t1")).toEqual([
      [null, "as first asked"],
      ["2026-10-02 09:00", "between"],
      ["2026-10-03 10:00", "later"]
    ])
    // not stamped
    expect(el(doc, "t1").getAttribute("changed")).toBe(PlanTime.isoTime(NOW))
    doc.decide("q1", "Drop it")
    doc.addCommit({ item: "q1" }, "abc1234", "did it")
    const old =
      '<p>older text</p><div class="plan-answer-block"><div class="plan-answer-title"><b>Answer</b> · Drop it</div></div>' +
      '<div class="plan-commits"><b>Commits:</b> x</div>' +
      '<ui-accordion class="spell-aside plan-original"><ui-title>Original Discussion</ui-title><ui-content>' +
      '<div class="plan-version" data-as-of="2026-09-01 10:00"><h5>As of 2026-09-01 10:00</h5><p>oldest</p></div>' +
      "</ui-content></ui-accordion>"
    expect(doc.restoreOriginal("q1", old, { asOf: "2026-09-02 10:00" })).toBe("added")
    expect(versions(doc, "q1")).toEqual([
      ["2026-09-01 10:00", "oldest"],
      ["2026-09-02 10:00", "older text"]
    ])
    expect(el(doc, "q1").querySelectorAll("epic-commit").length).toBe(1)
    expect(problems(doc)).toEqual([])
  })
})

////////////////
// ## Summary, check
////////////////

describe("PlanDoc summary and check", () => {
  test("summarizes the phases, the next one and what's open, in OPEN_KINDS' order", () => {
    const plan = freshPlan()
    plan.addPhase("One")
    plan.addPhase("Two")
    plan.setPhase(1, "done")
    plan.addItem("question", "which browser?")
    plan.addItem("issue", "fixed already")
    plan.setItem("i1", "done")
    const summary = plan.summary()
    expect(summary.title).toBe("Demo Plan")
    expect(summary.next).toEqual({ n: 2, number: "2", id: "p-two", name: "Two", status: "todo", estimate: undefined })
    expect(Object.keys(summary.open)).toEqual(["question", "judgement", "issue", "limit", "todo", "test"])
    expect(summary.open.question.map((item) => item.id)).toEqual(["q1"])
    expect(summary.open.issue).toEqual([])
  })

  test("check finds broken links, duplicate ids and what the definitions refuse", () => {
    const plan = freshPlan()
    el(plan, "o1").insertAdjacentHTML("beforeend", '<p id="o1">see <a href="#i7">I7</a></p>')
    plan
      .findSection("todos")!
      .insertAdjacentHTML("beforeend", '<epic-item id="t1" status="maybe" title="x"></epic-item>')
    expect(plan.check()).toEqual([
      'id "o1" used 2 times',
      'link to missing #i7 ("I7")',
      'bad value:  <epic-item id="t1"> `status="maybe"` isn\'t one of its values (`open`, `decided`, `done`, `canceled`)'
    ])
  })
})

////////////////
// ## Test answers (epic `epic-engine` P4)
////////////////

describe("PlanDoc test answers:  Owen's test run", () => {
  /** A fresh page with tests M1-T3, M1 in the test markup (Step, Should, Example), the others prose only. */
  function withTests() {
    const plan = freshPlan()
    const fields = EpicTests.fieldsHTML({
      step: 'Open <a class="epic-test-action" href="/epics/index.html">the Epics page</a>',
      should: "Every epic shows",
      example: { image: "tests/m1.png", text: "like this" }
    })
    plan.addItem("test", "The Epics page lists every epic", { details: fields })
    plan.addItem("test", "Send wakes the session", { details: "<p>Press Send with nobody listening.</p>" })
    plan.addItem("test", "Dark mode reads", { details: "<p>Switch to dark.</p>" })
    return plan
  }

  test("passed:  the test closed and reviewed, `M1 passed (Owen's run)` logged;  a note kept as his reply", () => {
    const plan = withTests()
    const at = new Date(2026, 9, 1, 9, 30).toISOString()
    expect(plan.applyMark({ id: "m1", action: "test", result: "passed", note: "fine", at })).toEqual({
      applied: true,
      did: "passed (Owen's run)"
    })
    const item = el(plan, "m1")
    expect([item.getAttribute("status"), item.getAttribute("reviewed")]).toEqual(["done", "2026-10-01"])
    expect(item.querySelector('epic-reply[from="Owen"]')?.getAttribute("re")).toBe("test passed")
    expect(plan.document.querySelector("#log > epic-event:last-of-type")?.textContent).toContain(
      "M1 passed (Owen's run)"
    )
    expect(problems(plan)).toEqual([])
  })

  // the run takes a screenshot on every card since 2026-10-22:  any answer's goes in his reply, under his words
  test("passed with a screenshot:  it shows in his reply;  a screenshot alone is a reply of its own", () => {
    const plan = withTests()
    plan.applyMark({ id: "m1", action: "test", result: "passed", note: "fine", shot: "tests/m1-20261022-1200.png" })
    const reply = el(plan, "m1").querySelector('epic-reply[from="Owen"]')!
    expect(reply.querySelector("p")?.textContent).toBe("fine")
    expect(reply.querySelector("img")?.getAttribute("src")).toBe("tests/m1-20261022-1200.png")
    plan.applyMark({ id: "m2", action: "test", result: "notnow", shot: "tests/m2-20261022-1200.png" })
    expect(el(plan, "m2").querySelector('epic-reply[from="Owen"] img')?.getAttribute("src")).toBe(
      "tests/m2-20261022-1200.png"
    )
    expect(problems(plan)).toEqual([])
  })

  test("failed:  a NEW issue with his note and screenshot, linked both ways;  the test stays open, `failed`", () => {
    const plan = withTests()
    const result = plan.applyMark({
      id: "M2",
      action: "test",
      result: "failed",
      note: "Nothing happened.\n\nThe pill stayed grey.",
      shot: "tests/m2-20261001-0930.png",
      at: new Date(2026, 9, 1, 9, 30).toISOString()
    })
    expect(result).toEqual({ applied: true, did: "failed (Owen's run):  filed I1", filed: "i1" })
    const test = el(plan, "m2")
    expect([test.getAttribute("status"), test.getAttribute("failed"), test.getAttribute("reviewed")]).toEqual([
      "open",
      "i1",
      "2026-10-01"
    ])
    expect(test.querySelector('epic-status a[href="#i1"]')?.textContent).toBe("I1")
    const issue = el(plan, "i1")
    expect(PlanItem.titleOf(issue)).toBe("M2 failed:  Send wakes the session")
    expect(issue.querySelector('a[href="#m2"]')?.textContent).toBe("M2")
    expect(issue.textContent).toContain("Owen:  Nothing happened.")
    expect(issue.textContent).toContain("The pill stayed grey.")
    const image = issue.querySelector("img")!
    expect([image.getAttribute("src"), image.getAttribute("alt")]).toEqual([
      "tests/m2-20261001-0930.png",
      "Owen's screenshot of M2"
    ])
    expect(plan.document.querySelector("#log > epic-event:last-of-type")?.textContent).toContain(
      "M2 failed (Owen's run):  filed I1"
    )
    expect(problems(plan)).toEqual([])
    // a later run passes it:  closed, its `failed` gone
    plan.applyMark({ id: "m2", action: "test", result: "passed" })
    expect([test.getAttribute("status"), test.hasAttribute("failed")]).toEqual(["done", false])
  })

  test("a closed test that fails again reopens;  with no note or screenshot the issue says only the run", () => {
    const plan = withTests()
    plan.setItem("m3", "done")
    expect(plan.applyMark({ id: "m3", action: "test", result: "failed" }).did).toBe("failed (Owen's run):  filed I1")
    expect(el(plan, "m3").getAttribute("status")).toBe("open")
    expect(el(plan, "i1").querySelector("img")).toBeNull()
  })

  test("skip:  canceled, `no longer applies (Owen's run)`", () => {
    const plan = withTests()
    expect(plan.applyMark({ id: "m3", action: "test", result: "skip" }).did).toBe(
      "canceled:  no longer applies (Owen's run)"
    )
    expect([el(plan, "m3").getAttribute("status"), el(plan, "m3").getAttribute("reviewed")]).toEqual([
      "canceled",
      "2026-10-01"
    ])
  })

  test("not now:  stays open, deferred today;  the next run puts it last", () => {
    const plan = withTests()
    expect(plan.applyMark({ id: "m1", action: "test", result: "notnow" }).did).toBe("not now:  deferred (Owen's run)")
    const item = el(plan, "m1")
    expect([item.getAttribute("status"), item.getAttribute("deferred"), item.hasAttribute("reviewed")]).toEqual([
      "open",
      "2026-10-01",
      false
    ])
    expect(EpicTests.openIn(plan).map((test) => test.id)).toEqual(["M2", "M3", "M1"])
  })

  test("a COMMENT with any result lands on the test as Owen's reply;  a skip's in its cancel line too", () => {
    const plan = withTests()
    const at = new Date(2026, 9, 1, 9, 30).toISOString()
    const replyOf = (id: string) => {
      const reply = el(plan, id).querySelector('epic-reply[from="Owen"]')
      return reply && [reply.getAttribute("re"), reply.textContent?.trim()]
    }
    plan.applyMark({ id: "m1", action: "test", result: "notnow", note: "Needs main first.", at })
    expect([el(plan, "m1").getAttribute("status"), replyOf("m1")]).toEqual([
      "open",
      ["test not now", "Needs main first."]
    ])
    expect(plan.applyMark({ id: "m3", action: "test", result: "skip", note: "Moot since P3.", at }).did).toBe(
      'canceled:  no longer applies (Owen\'s run):  "Moot since P3."'
    )
    expect(replyOf("m3")).toEqual(["test skipped", "Moot since P3."])
    plan.applyMark({ id: "m2", action: "test", result: "failed", note: "Half of it.", at })
    expect(replyOf("m2")).toEqual(["test failed", "Half of it."])
    expect(el(plan, "i1").textContent).toContain("Owen:  Half of it.")
    expect(problems(plan)).toEqual([])
  })

  // epic `epic-engine` P51 (Q53):  answered inline, with the page's own marks
  test("inline:  Approve closes it;  the note box's x cancels it, his note and picture kept;  a revisit is left", () => {
    const plan = withTests()
    const at = new Date(2026, 9, 1, 9, 30).toISOString()
    expect(plan.applyMark({ id: "m1", action: "approve" }).did).toBe("approved:  closed (passed)")
    expect(
      plan.applyMark({ id: "m3", action: "skip", note: "Moot.", shot: "tests/m3-20261029-1432.png", at }).did
    ).toBe('canceled:  no longer applies (Owen\'s run):  "Moot."')
    const reply = el(plan, "m3").querySelector('epic-reply[from="Owen"]')!
    expect([
      el(plan, "m3").getAttribute("status"),
      reply.getAttribute("re"),
      reply.querySelector("img")?.getAttribute("src")
    ]).toEqual(["canceled", "test skipped", "tests/m3-20261029-1432.png"])
    const left = plan.applyMark({
      id: "m2",
      action: "revisit",
      when: "soon",
      note: "It half worked",
      shot: "tests/m2-20261029-1432.png",
      at
    })
    expect(left.applied).toBe(false)
    expect(el(plan, "m2").getAttribute("status")).toBe("open")
    expect(problems(plan)).toEqual([])
  })

  test("another item's x keeps the note's picture in his reply", () => {
    const plan = withTests()
    plan.addItem("judgement", "a call")
    plan.applyMark({ id: "j1", action: "skip", shot: "tests/j1-20261029-1432.png" })
    expect(el(plan, "j1").querySelector('epic-reply[from="Owen"] img')?.getAttribute("src")).toBe(
      "tests/j1-20261029-1432.png"
    )
    expect(el(plan, "j1").getAttribute("status")).toBe("open")
  })

  test("prepared (Start testing):  stamped with its place;  Owen's order puts the prepared first, by place", () => {
    const plan = withTests()
    plan.prepareTest("m3", 1)
    plan.prepareTest("m1", 2)
    expect(el(plan, "m3").getAttribute("prepared")).toBe("1")
    expect(EpicTests.openIn(plan).map((test) => test.id)).toEqual(["M3", "M1", "M2"])
    expect(plan.document.querySelector("#log > epic-event:last-of-type")?.textContent).toContain(
      "M1 prepared for Owen's testing, number 2"
    )
    expect(problems(plan)).toEqual([])
  })

  test("a test's answer on anything but a test is dropped (`gone`);  an unknown result is left", () => {
    const plan = withTests()
    plan.addItem("todo", "a todo")
    expect(plan.applyMark({ id: "t1", action: "test", result: "passed" })).toEqual({
      applied: false,
      gone: true,
      left: "T1 isn't a test:  its answer dropped"
    })
    expect(plan.applyMark({ id: "m1", action: "test", result: "maybe" })).toEqual({
      applied: false,
      left: "a test's answer?  maybe"
    })
  })

  test("the run's tests:  page order, each with its Step (and action links), Should, Example;  older ones prose", () => {
    const plan = withTests()
    plan.setItem("m3", "canceled")
    expect(EpicTests.openIn(plan)).toEqual([
      {
        id: "M1",
        title: "The Epics page lists every epic",
        step: "Open the Epics page",
        actions: [{ text: "the Epics page", href: "/epics/index.html" }],
        should: "Every epic shows",
        example: "like this",
        image: "tests/m1.png"
      },
      { id: "M2", title: "Send wakes the session", prose: "Press Send with nobody listening." }
    ])
    expect(problems(plan)).toEqual([])
  })
})

// epic `epic-engine` I359:  Owen's x canceled I31;  his Do this a few seconds later stayed struck through
describe("applyMark():  a Do this, Make Todo or Revisit on a canceled item reopens it first", () => {
  const later = new Date(NOW.getTime() + 15_000).toISOString()
  const earlier = new Date(NOW.getTime() - 15_000).toISOString()

  test("Do this on a canceled issue:  reopened, then wanted as on an open one;  its line and the log say so", () => {
    const plan = freshPlan()
    plan.addItem("issue", "close it, not needed")
    plan.applyMark({ id: "i1", action: "drop" })
    expect(el(plan, "i1").getAttribute("status")).toBe("canceled")
    const result = plan.applyMark({ id: "i1", action: "todo", at: later }) as { did: string }
    expect(result.did).toMatch(/^reopened;  /)
    expect(el(plan, "i1").getAttribute("status")).toBe("open")
    expect(el(plan, "i1").hasAttribute("urgent")).toBe(true)
    const log = Array.from(plan.document.querySelectorAll("#log > epic-event")).map((event) => event.textContent)
    expect(log).toContain("I1 reopened:  close it, not needed -- wanted back by Owen in review")
  })

  test("Make Todo on a canceled question:  reopened, and its todo made", () => {
    const plan = freshPlan()
    plan.addItem("question", "which way?")
    plan.setItem("q1", "canceled")
    const result = plan.applyMark({ id: "q1", action: "todo", at: later }) as { did: string }
    expect(result.did).toMatch(/^reopened;  /)
    expect(el(plan, "q1").getAttribute("status")).toBe("open")
    expect(plan.document.querySelectorAll('epic-item[id^="t"]').length).toBe(1)
  })

  test("Revisit on a canceled issue:  reopened, the revisit still left for Claude (`reopened` set)", () => {
    const plan = freshPlan()
    plan.addItem("issue", "talk it over")
    plan.setItem("i1", "canceled")
    const result = plan.applyMark({ id: "i1", action: "revisit", when: "soon", note: "wait", at: later })
    expect(result).toMatchObject({ applied: false, reopened: true })
    expect(el(plan, "i1").getAttribute("status")).toBe("open")
  })

  test("NOT when it was canceled after the mark, nor at the ✓ (Saw it), nor a done item", () => {
    const plan = freshPlan()
    plan.addItem("issue", "closed since")
    plan.addItem("issue", "saw it")
    plan.addItem("issue", "done")
    plan.setItem("i1", "canceled")
    plan.setItem("i2", "canceled")
    plan.setItem("i3", "done")
    const early = plan.applyMark({ id: "i1", action: "revisit", when: "soon", at: earlier })
    expect(early).not.toHaveProperty("reopened")
    expect(el(plan, "i1").getAttribute("status")).toBe("canceled")
    plan.applyMark({ id: "i2", action: "approve", at: later })
    expect(el(plan, "i2").getAttribute("status")).toBe("canceled")
    const done = plan.applyMark({ id: "i3", action: "revisit", when: "soon", at: later })
    expect(done).not.toHaveProperty("reopened")
    expect(el(plan, "i3").getAttribute("status")).toBe("done")
  })
})
