import { core, Thing, List, App, View, ViewableList, Place, h, sendCall, withSpellPositions } from "@spell/core"

////////////
// ## A task
////////////
// Something to do:  its title, its priority, and whether it's done.
// Each task is its own element on the page, `<task-list-task>`.
// A click selects it, shift and command (ctrl) more, for the property editor (`selectable`);
// a drag moves it, the selected ones with it (`draggable`).

export class Task extends View {
  static elementTag = core.defineElement(this, "test-project")

  /** What to do */
  // - its "title" is text
  static { this.declareProp("title", { type: "text" }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  /** Anything else about it */
  // - its "notes" is text
  static { this.declareProp("notes", { type: "text" }) }
  get notes() { return this.getProp("notes") }
  set notes(value) { this.setProp("notes", value) }

  // - its "priority" is one of low, normal or high
  static Priorities = ["low", "normal", "high"]
  static { this.declareProp("priority", { oneOf: Task.Priorities }) }
  get priority() { return this.getProp("priority") }
  set priority(value) { this.setProp("priority", value) }

  // - its "done" is yes or no
  static { this.declareProp("done", { type: "choice" }) }
  get done() { return this.getProp("done") }
  set done(value) { this.setProp("done", value) }

  /** Where it sits in its checklist, from 1:  kept with it, so the order people drag the tasks into comes back */
  // - its "order" is number
  static { this.declareProp("order", { type: "number" }) }
  get order() { return this.getProp("order") }
  set order(value) { this.setProp("order", value) }

  get isDone() {
    return this.done
  }

  get isActive() {
    return !this.isDone
  }

  /** Gone from where it's kept:  a task kept nowhere has nothing to do;  each kind of kept task says how, in its keeper's file */
  throwAway() {
    return
  }

  /** A form of its own, bound to it:  checking the box, or typing a title, changes the task;  its priority shows only when it isn't normal */
  draw() {
    return h("ui-form", { "prop:value": this },
      h("ui-stack", { direction: "horizontal", spacing: "sm" },
        h("ui-icon", { name: "grip vertical", color: "grey", "aria-label": "Drag" }),
        h("ui-checkbox", { name: "done", "aria-label": "Done" }),
        h("ui-input", { part: "title", name: "title", "aria-label": "Task", appearance: "transparent", fluid: true }),
        () => core.drawIf(() => this.priority !== "normal", () => [
          h("ui-label", { size: "tiny", color: () => this.priority === "high" ? "red" : "grey" },
            () => this.priority
          )
        ])
      )
    )
  }

  static draggable = true

  static selectable = true

  /** a task is in one checklist at a time */
  get checklist() {
    return Checklist.ownerOf(this)
  }

  get lastChecklist() {
    return Checklist.lastOwnerOf(this)
  }
}
core.describeAction(Task, "throwAway", { title: "Throw It Away", undoneAs: "Throw It Away" })

export function testCheckingOneOff(...args) {
  return sendCall("test_checking_one_off", args)
}
// -----------
//////////////////////////////////////////
// ## Task List:  where the tasks are kept
//////////////////////////////////////////
// The app asks a KEEPER for its tasks, and never says where they are:
// each kind of keeper is in a file of its own, and says it in its own way.
//   TaskList.browser.api.spell:  in this browser, the one it starts with
//   TaskList.server.api.spell:  in a JSON file on the server
//   TaskList.csv.api.spell:  in a CSV file on the server
//   TaskList.atmosphere.api.spell:  in your own atmosphere account, Bluesky's AT Protocol
// Every keeper does the same three things:
// - its kept tasks:  the tasks it has, read when the app picks it
// - keep a new task titled ...:  a new task, kept from now on
// - throw away a task:  a task's own action, which its kind of task says
// A task kept anywhere saves itself as it changes:  ticking it, or typing its title, is kept, with no save step.
// Its place in the list is kept the same way, as its order:  so the tasks come back in the order people dragged them into.

export class TaskKeeper extends Thing {
  /** the tasks it has, in any order:  the app puts them in their own order */
  // - its "kept tasks" is a list of tasks
  static { this.declareProp("keptTasks", { itemType: "Task", init: () => new List({ instanceType: "Task" }) }) }
  get keptTasks() { return this.getProp("keptTasks") }
  set keptTasks(value) { this.setProp("keptTasks", value) }

  /** a new task, kept from now on, which it hands back */
  keepANewTaskTitledTitle(title) {
    return new Task({ title: title })
  }
}
core.describeAction(TaskKeeper, "keepANewTaskTitledTitle", { title: "Keep a New Task Titled Title", undoneAs: "Keep a New Task Titled Title" })
// -----------
//////////////////////////
// ## Kept in this browser
//////////////////////////

export class BrowserTask extends Task {
  static elementTag = core.defineElement(this, "test-project")

  throwAway() {
    core.removeSaved(this)
  }

  static savedIn = {
    place: "@spell/test/tasks-in-four-places#browser_storage",
    collection: "browser_tasks",
    times: ["created", "modified"]
  }

  // - it lives in browser storage
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/TaskList.browser.api.spell", start: 273, end: 300 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in browser storage
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/TaskList.browser.api.spell", start: 273, end: 300 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class BrowserKeeper extends TaskKeeper {
  static { this.declareProp("keptTasks", { declaredAt: { path: "/TaskList.browser.api.spell", start: 392, end: 430 }, readsFrom: ["@spell/test/tasks-in-four-places#browser_storage"] }) }
  get keptTasks() { return core.waitedValue(this, "keptTasks", (how) => core.waitedSteps(this, function* () {
    return yield core.savedThings(BrowserTask, {}, how)
  })) }

  keepANewTaskTitledTitle(title) {
    const task = new BrowserTask({ title: title })
    core.saveThing(task)
    return task
  }
}

/**
 * The tasks stay on this device, in this browser's own storage:  nobody else sees them, and no server is asked.
 * The app starts here, so it runs with no server and no sign-in.
 */
export class BrowserStorage extends Place {}
export let browserStorage

core.describeAction(BrowserTask, "throwAway", { title: "Throw It Away", undoneAs: "Throw It Away" })

core.describeAction(BrowserKeeper, "keepANewTaskTitledTitle", { title: "Keep a New Task Titled Title", undoneAs: "Keep a New Task Titled Title" })
// -----------
///////////////////////////////////////
// ## Kept in a JSON file on the server
///////////////////////////////////////

export class ServerTask extends Task {
  static elementTag = core.defineElement(this, "test-project")

  throwAway() {
    core.removeSaved(this)
  }

  static savedIn = {
    place: "@spell/test/tasks-in-four-places#task_files",
    collection: "server_tasks",
    times: ["created", "modified"]
  }

  // - it lives in task files
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/TaskList.server.api.spell", start: 416, end: 438 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in task files
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/TaskList.server.api.spell", start: 416, end: 438 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class ServerKeeper extends TaskKeeper {
  static { this.declareProp("keptTasks", { declaredAt: { path: "/TaskList.server.api.spell", start: 528, end: 565 }, readsFrom: ["@spell/test/tasks-in-four-places#task_files"] }) }
  get keptTasks() { return core.waitedValue(this, "keptTasks", (how) => core.waitedSteps(this, function* () {
    return yield core.savedThings(ServerTask, {}, how)
  })) }

  keepANewTaskTitledTitle(title) {
    const task = new ServerTask({ title: title })
    core.saveThing(task)
    return task
  }
}

/**
 * The tasks are a project data folder on Spell's server:  each task a JSON file, in this project's `__data/tasks`.
 * Everyone who runs the app shares them, and each person changes only the tasks they made.
 * Open one in an editor and change it:  the app shows it at its next check.
 */
export class TaskFile extends Place {}
export let taskFiles

core.describeAction(ServerTask, "throwAway", { title: "Throw It Away", undoneAs: "Throw It Away" })

core.describeAction(ServerKeeper, "keepANewTaskTitledTitle", { title: "Keep a New Task Titled Title", undoneAs: "Keep a New Task Titled Title" })
// -----------
//////////////////////////////////////
// ## Kept in a CSV file on the server
//////////////////////////////////////

export class SheetTask extends Task {
  static elementTag = core.defineElement(this, "test-project")

  throwAway() {
    core.removeSaved(this)
  }

  static savedIn = {
    place: "@spell/test/tasks-in-four-places#task_sheet",
    collection: "sheet_tasks",
    times: ["created", "modified"]
  }

  // - it lives in task sheet
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/TaskList.csv.api.spell", start: 569, end: 591 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in task sheet
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/TaskList.csv.api.spell", start: 569, end: 591 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class SheetKeeper extends TaskKeeper {
  static { this.declareProp("keptTasks", { declaredAt: { path: "/TaskList.csv.api.spell", start: 679, end: 715 }, readsFrom: ["@spell/test/tasks-in-four-places#task_sheet"] }) }
  get keptTasks() { return core.waitedValue(this, "keptTasks", (how) => core.waitedSteps(this, function* () {
    return yield core.savedThings(SheetTask, {}, how)
  })) }

  keepANewTaskTitledTitle(title) {
    const task = new SheetTask({ title: title })
    core.saveThing(task)
    return task
  }
}

/**
 * The tasks are one CSV file on Spell's server, this project's `__data/tasks.csv`:  a row each, under the columns its first line names.
 * Everyone who runs the app shares it, and anyone changes any row:  a CSV file has no column saying whose a row is.
 * Each change rewrites only its own line, so the file reads well in a diff;  open it in a sheet or an editor and change it,
 * and the app shows it at its next check.
 */
export class TaskSheet extends Place {}
export let taskSheet

core.describeAction(SheetTask, "throwAway", { title: "Throw It Away", undoneAs: "Throw It Away" })

core.describeAction(SheetKeeper, "keepANewTaskTitledTitle", { title: "Keep a New Task Titled Title", undoneAs: "Keep a New Task Titled Title" })
// -----------
/////////////////////////////////////
// ## Kept in your atmosphere account
/////////////////////////////////////

export class SkyTask extends Task {
  static elementTag = core.defineElement(this, "test-project")

  throwAway() {
    core.removeSaved(this)
  }

  /** whose it is:  the account it's in, which a record can't claim */
  // a sky task has an owner as text
  static { this.declareProp("owner", { type: "text", declaredAt: { path: "/TaskList.atmosphere.api.spell", start: 467, end: 564 } }) }
  get owner() { return this.getProp("owner") }
  set owner(value) { this.setProp("owner", value) }

  static savedIn = {
    place: "@spell/test/tasks-in-four-places#task_sky",
    collection: "sky_tasks",
    times: ["created", "modified"]
  }

  // - it is loaded from "spaces.spell.examples.tasklist.task"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/TaskList.atmosphere.api.spell", start: 361, end: 416 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "spaces.spell.examples.tasklist.task"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/TaskList.atmosphere.api.spell", start: 361, end: 416 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class SkyKeeper extends TaskKeeper {
  /** only your own:  everyone's tasks are in their own accounts */
  static { this.declareProp("keptTasks", { declaredAt: { path: "/TaskList.atmosphere.api.spell", start: 599, end: 661 }, readsFrom: ["@spell/test/tasks-in-four-places#task_sky"] }) }
  get keptTasks() { return core.waitedValue(this, "keptTasks", (how) => core.waitedSteps(this, function* () {
    return yield core.savedThings(SkyTask, { filter: { owner: core.currentPerson().id } }, how)
  })) }

  keepANewTaskTitledTitle(title) {
    const task = new SkyTask({ title: title })
    core.saveThing(task)
    return task
  }
}

/**
 * The tasks are records in your own atmosphere account, Bluesky's AT Protocol, as Statusphere's statuses are:
 * sign in, and they go with you to any app that reads them.
 * Records there are public:  anyone can read them, so keep nothing private in a task.
 */
export class TaskSky extends Place {}
export let taskSky

core.describeAction(SkyTask, "throwAway", { title: "Throw It Away", undoneAs: "Throw It Away" })

core.describeAction(SkyKeeper, "keepANewTaskTitledTitle", { title: "Keep a New Task Titled Title", undoneAs: "Keep a New Task Titled Title" })
// -----------
///////////////
// ## Task List
///////////////
// A to-do list:  add a task, check it off, filter the list, and edit the selected tasks together.
// Its tasks are this project's own `task`, in Task.spell;  this file holds their list, and the app.
// Where they're kept is the person's pick, "Keep them in":  each place is a keeper in an API file of its own,
// TaskList.browser.api.spell, TaskList.server.api.spell, TaskList.csv.api.spell and TaskList.atmosphere.api.spell, all doing what TaskList.api.spell says.

///////////////////
// ## The checklist
///////////////////
// The tasks, each its own element inside it:  `<task-list-checklist>`, around its `<task-list-task>`s.

export class Checklist extends ViewableList {
  static instanceType = Task
  static elementTag = core.defineElement(this, "test-project")

  /** What it shows:  every task, the ones still to do, or the ones done */
  // - its "showing" is one of all, active or done
  //   it "is showing (showing)"
  static Showings = ["all", "active", "done"]
  static { this.declareProp("showing", { oneOf: Checklist.Showings }) }
  get showing() { return this.getProp("showing") }
  set showing(value) { this.setProp("showing", value) }
  isShowingShowing(showing) {
    return this.showing === showing
  }

  /** a drop has moved its tasks:  each keeps its new place */
  whenTaskDroppedOn(task) {
    this.keepTheOrder()
  }

  drawEachItem(item) {
    // each task, unless the filter hides it
    if (this.isShowingShowing("active") && item.isDone) return undefined
    if (this.isShowingShowing("done") && item.isActive) return undefined
    return core.drawThing(item)
  }

  /** Its tasks one under the other;  while it's empty, a line saying so */
  draw() {
    return h("ui-stack", { spacing: "xs" },
      () => core.drawIf(() => this.isEmpty, () => [h("ui-text", { color: "grey" }, "Nothing to do")]),
      h("slot")
    )
  }

  /** Each task keeps its place in the list, from 1, where it's kept:  so the order people drag them into comes back next time */
  keepTheOrder() {
    this.forEach(withSpellPositions((task, place) => (task.order = place)))
  }

  static reorderItemsAfter = 0

  static exclusive = true
}
core.describeAction(Checklist, "keepTheOrder", { title: "Keep the Order", undoneAs: "Keep the Order" })

// on the page, its tasks can be dragged to another place:  they move as the pointer does, gliding there

export function testTheFilter(...args) {
  return sendCall("test_the_filter", args)
}
export function testADraggedOrderIsKept(...args) {
  return sendCall("test_a_dragged_order_is_kept", args)
}

/////////////
// ## The app
/////////////
// Its toolbar, the new task's field, then the list beside the property editor.

export class TaskList extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // "checklist" is a new checklist
  static { this.declareProp("checklist", { init: () => new Checklist({ id: "checklist" }), early: true }) }
  get checklist() { return this.getProp("checklist") }
  set checklist(value) { this.setProp("checklist", value) }

  /** The next task's title, as the new task's field holds it */
  // - its "draft" is text
  static { this.declareProp("draft", { type: "text" }) }
  get draft() { return this.getProp("draft") }
  set draft(value) { this.setProp("draft", value) }

  get activeCount() {
    return this.checklist.filter((task) => task.isActive).length
  }
  static { core.rememberGetter(this.prototype, "activeCount") }

  /** Where the tasks are kept:  this browser, a JSON file on the server, a CSV file on the server, or your atmosphere account */
  // - its "storage" is one of browser, server, csv or atmosphere
  static Storages = ["browser", "server", "csv", "atmosphere"]
  static { this.declareProp("storage", { oneOf: TaskList.Storages }) }
  get storage() { return this.getProp("storage") }
  set storage(value) { this.setProp("storage", value) }

  /** Who keeps them, for where they're kept:  one of the keepers in the API files */
  // - its "keeper" is a task keeper
  static { this.declareProp("keeper", { type: "TaskKeeper" }) }
  get keeper() { return this.getProp("keeper") }
  set keeper(value) { this.setProp("keeper", value) }

  onStorageChange(event) {
    return core.steps(this, function* onStorageChange() {
      if (this.storage === "server") this.keeper = new ServerKeeper()
      else if (this.storage === "csv") this.keeper = new SheetKeeper()
      else if (this.storage === "atmosphere") this.keeper = new SkyKeeper()
      else this.keeper = new BrowserKeeper()
      yield this.fillTheChecklist()
    })
  }

  /** The keeper's tasks, in the list;  a keeper with none starts with a few */
  fillTheChecklist() {
    return core.steps(this, function* fillTheChecklist() {
      core.clear(this.checklist)
      core.map(core.sortedBy(yield core.answerOf(this.keeper, "keptTasks"), (item) => item.order), (task) => this.checklist.append(task))
      if (!this.checklist.isEmpty) return
      this.addTheStartingTaskTitleWithPriorityLevel("Write the Task List example", "high")
      this.addTheStartingTaskTitleWithPriorityLevel("Teach it to draw", "normal")
      this.addTheStartingTaskTitleWithPriorityLevel("Select some tasks, then edit them together", "normal")
      this.addTheStartingTaskTitleWithPriorityLevel("Drag tasks to reorder them", "low")
      this.checklist.firstItem.done = true
    })
  }

  /** A new task list keeps its tasks in this browser, and shows every one */
  create() {
    this.checklist.showing = "all"
    this.storage = "browser"
    this.keeper = new BrowserKeeper()
    core.holdWhile(() => this.fillTheChecklist())
  }

  addTheStartingTaskTitleWithPriorityLevel(title, level) {
    const task = this.keeper?.keepANewTaskTitledTitle(title)
    task.priority = level
    this.checklist.append(task)
    task.order = this.checklist.length
  }

  /** The draft, as a new task at the end of the list;  the field empties */
  addTheDraft() {
    if (this.draft === "") return
    const title = this.draft
    const task = this.keeper?.keepANewTaskTitledTitle(title)
    task.priority = "normal"
    this.checklist.append(task)
    task.order = this.checklist.length
    this.draft = ""
  }

  showAll() {
    this.checklist.showing = "all"
  }
  get showAllIsSelected() {
    return this.checklist.isShowingShowing("all")
  }

  showToDo() {
    this.checklist.showing = "active"
  }
  get showToDoIsSelected() {
    return this.checklist.isShowingShowing("active")
  }

  showDone() {
    this.checklist.showing = "done"
  }
  get showDoneIsSelected() {
    return this.checklist.isShowingShowing("done")
  }

  removeTheDoneTasks() {
    this.checklist.filter((task) => task.isDone).forEach((task) => {
      task.throwAway()
      this.checklist.remove(task)
    })
  }

  /** The property editor edits every selected task at once:  a property they disagree on shows Mixed */
  draw() {
    return h("ui-container",
      h("ui-stack",
        h("ui-toolbar", { menu: "tasks menu", "aria-label": "Tasks" },
          h("ui-text", { slot: "title", size: "large" }, "Task List"),
          h("ui-text", { slot: "right" },
            () => core.drawIf(() => this.activeCount === 0, () => ["All done"], () => [() => this.activeCount, " to do"])
          )
        ),
        h("ui-form", { "prop:value": this },
          h("ui-stack",
            h("ui-field", { label: "Keep them in", inline: true },
              h("ui-select", { name: "storage" },
                h("ui-item", { value: "browser", icon: "desktop" }, "This browser"),
                h("ui-item", { value: "server", icon: "server" }, "A JSON file on the server"),
                h("ui-item", { value: "csv", icon: "table" }, "A CSV file on the server"),
                h("ui-item", { value: "atmosphere", icon: "cloud" }, "Your atmosphere account")
              )
            ),
            h("ui-input", { name: "draft", placeholder: "Something to do", "aria-label": "New task", fluid: true, action: true },
              h("ui-button", {
                slot: "action",
                color: "primary",
                disabled: () => this.draft === "",
                onClick: () => sendCall("add_the_draft", [], this),
                style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
              }, "Add")
            )
          )
        ),
        h("ui-grid", { columns: "2", stackable: true, "context-menu": "list menu" },
          () => core.drawThing(this.checklist),
          h("ui-property-editor", { label: "Selected tasks", schema: "task-list-task", "prop:value": () => this.checklist.selection },
            h("ui-property", { name: "title" }),
            h("ui-property", { name: "priority" }),
            h("ui-property", { name: "done" }),
            h("ui-property", { name: "notes" })
          )
        )
      )
    )
  }
}
export let taskList
core.describeAction(TaskList, "fillTheChecklist", { title: "Fill the Checklist", undoneAs: "Fill the Checklist" })
core.describeAction(TaskList, "addTheStartingTaskTitleWithPriorityLevel", { title: "Add the Starting Task Title with Priority Level", undoneAs: "Add the Starting Task Title with Priority Level" })
core.describeAction(TaskList, "addTheDraft", { title: "Add the Draft", undoneAs: "Add the Draft" })
core.describeAction(TaskList, "showAll", { title: "All", icon: "list", selectedWhen: "showAllIsSelected", undoneAs: "All" })
core.describeAction(TaskList, "showToDo", { title: "To do", icon: "square outline", selectedWhen: "showToDoIsSelected", undoneAs: "To do" })
core.describeAction(TaskList, "showDone", { title: "Done", icon: "check square outline", selectedWhen: "showDoneIsSelected", undoneAs: "Done" })
core.describeAction(TaskList, "removeTheDoneTasks", { title: "Remove the Done Tasks", icon: "trash alternate outline", undoneAs: "Remove the Done Tasks" })

// Where the tasks are kept:  the person picks, and the app asks that keeper

// Which tasks the list shows:  the toolbar ticks the one it's showing

// The toolbar's buttons, and the list's right click:  the same actions
// - its "tasks menu" is a menu of "show all", "show to do", "show done", "-" and "remove the done tasks"
core.describeMenu(TaskList, "tasksMenu", { items: ["showAll", "showToDo", "showDone", "-", "removeTheDoneTasks"] })
// - its "show menu" is a menu of "show all", "show to do" and "show done" titled "Show"
core.describeMenu(TaskList, "showMenu", { items: ["showAll", "showToDo", "showDone"], title: "Show" })
// - its "list menu" is a menu of "show menu", "-" and "remove the done tasks"
core.describeMenu(TaskList, "listMenu", { items: ["showMenu", "-", "removeTheDoneTasks"] })
// A right click on the list:  which tasks it shows, as a menu of its own, then tidying up
// -----------
core.installStyles("@spell/test/tasks-in-four-places/styles.css", `/* File styles.css:  what Spell UI's tags can't say yet.¬   - Each task is an element of its own inside the list, <task-list-checklist>:¬     <task-list-browser-task>, <task-list-server-task> or <task-list-sky-task>, for where it's kept.¬   - Its title's field fills the row by itself:  it's \`fluid\`, in a row of a \`<stack>\`. */¬¬/* done:  it fades */¬task-list-checklist > [done] {¬  opacity: 0.6;¬}¬`)
// -----------

// -----------

/** Binds each thing the program keeps, from Python's state. */
export function adopt(state) {
  browserStorage = state["browser_storage"]
  taskFiles = state["task_files"]
  taskSheet = state["task_sheet"]
  taskSky = state["task_sky"]
  taskList = state["task_list"]
}

