/**
 * Tests of `AgentList`:  where the list lives (epic, worktree, main), the name prefix, add / set / done, and the file
 * going once the list is empty.  In scratch checkouts.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { AgentList, AgentListError } from "spell/epic/tools/AgentList";

const SCRATCH = realpathSync(mkdtempSync(join(tmpdir(), "agent-list-")));
afterAll(() => rmSync(SCRATCH, { recursive: true, force: true }));

/** A scratch checkout:  `main`'s root, or worktree `name`'s, with that epic's epic page when `epic` is set. */
function checkout(worktree?: string, { epic = false } = {}): string {
  const root = worktree
    ? join(SCRATCH, "repo", ".claude", "worktrees", worktree)
    : join(SCRATCH, "repo");
  mkdirSync(root, { recursive: true });
  if (epic && worktree) {
    mkdirSync(join(root, "epics", worktree), { recursive: true });
    writeFileSync(
      join(root, "epics", worktree, `${worktree}.plan.html`),
      "<!doctype html>",
    );
  }
  return root;
}

describe("where the list lives", () => {
  test("a worktree with its epic's epic page:  the epic's folder, named for the epic", () => {
    const root = checkout("big", { epic: true });
    const list = new AgentList(root);
    expect(list.file).toBe(join(root, "epics", "big", "agents.json5"));
    expect(list.prefix).toBe("big");
  });

  test("a worktree with no epic:  its root, named for the worktree", () => {
    const root = checkout("plain");
    const list = new AgentList(root);
    expect(list.file).toBe(join(root, ".spell-agents.json5"));
    expect(list.prefix).toBe("plain");
  });

  test("the main checkout:  its root, `main`;  `--epic` picks an epic's list", () => {
    const root = checkout();
    expect(new AgentList(root).prefix).toBe("main");
    expect(new AgentList(root).file).toBe(join(root, ".spell-agents.json5"));
    expect(new AgentList(root, { epic: "seo" }).file).toBe(
      join(root, "epics", "seo", "agents.json5"),
    );
    expect(new AgentList(root, { epic: "seo" }).prefix).toBe("seo");
  });
});

describe("redirects", () => {
  test("forPlanDoc():  the list beside an epic page, named for its epic", () => {
    const root = checkout("doc", { epic: true });
    const list = AgentList.forPlanDoc(
      join(root, "epics", "doc", "doc.plan.html"),
    );
    expect(list.file).toBe(join(root, "epics", "doc", "agents.json5"));
    expect(list.prefix).toBe("doc");
  });

  test("redirect() adds an untold note;  told() marks them;  empty and long notes, and unknown agents, throw", async () => {
    const list = new AgentList(checkout("steer", { epic: true }));
    list.add("aaa", "docstrings");
    await list.redirect("aaa", "only the exported ones");
    await list.redirect("steer-aaa", "and skip the tests");
    expect(list.untold.map((it) => it.note)).toEqual([
      "only the exported ones",
      "and skip the tests",
    ]);
    expect(list.told("aaa")).toBe(2);
    expect(list.untold).toEqual([]);
    expect(list.told("aaa")).toBe(0);
    await expect(list.redirect("aaa", " \n ")).rejects.toThrow(/empty note/);
    await expect(list.redirect("aaa", "x".repeat(4001))).rejects.toThrow(
      /over 4000/,
    );
    await expect(list.redirect("bbb", "x")).rejects.toThrow(AgentListError);
    list.done("aaa");
  });
});

describe("names", () => {
  test("prefixed once", () => {
    const list = new AgentList(checkout("names"));
    expect(list.fullName("aaa")).toBe("names-aaa");
    expect(list.fullName("names-aaa")).toBe("names-aaa");
  });
});

describe("add, set, done", () => {
  const list = new AgentList(checkout("work", { epic: true }));

  test("add writes an entry with its full name, status and start", () => {
    const entry = list.add("aaa", "docstrings in string.ts", { taskId: "t1" });
    expect(entry).toMatchObject({
      name: "work-aaa",
      task: "docstrings in string.ts",
      status: "active",
      taskId: "t1",
    });
    expect(Date.parse(entry.started)).not.toBeNaN();
    expect(JSON.parse(readFileSync(list.file, "utf8"))).toEqual([entry]);
  });

  test("a running name can't be added again;  a status must be one it knows", () => {
    expect(() => list.add("work-aaa", "again")).toThrow(AgentListError);
    expect(() => list.add("bbb", "x", { status: "waiting" })).toThrow(
      /isn't `active` or `blocked on <name>`/,
    );
  });

  test("set changes the status, by short or full name", () => {
    list.add("bbb", "waits for aaa", { status: "blocked on work-aaa" });
    expect(list.set("bbb", { status: "active" }).status).toBe("active");
    expect(list.set("work-bbb", { taskId: "t2" }).taskId).toBe("t2");
  });

  test("set leaves a field it isn't given alone, even passed as undefined (the CLI's missing flag)", () => {
    const entry = list.set("aaa", { status: undefined, taskId: "t1" });
    expect(entry).toMatchObject({ status: "active", taskId: "t1" });
  });

  test("set --doing keeps one short line and when it was set;  other fields stay;  empty clears it", () => {
    const entry = list.set("aaa", { doing: "  running\n unit   tests " });
    expect(entry).toMatchObject({
      doing: "running unit tests",
      status: "active",
    });
    expect(Date.parse(entry.doingAt!)).not.toBeNaN();
    expect(list.set("aaa", { doing: "x".repeat(300) }).doing).toHaveLength(120);
    expect(list.set("aaa", { taskId: "t9" }).doing).toHaveLength(120);
    expect(list.set("aaa", { doing: "" }).doing).toBe("");
  });

  test("othersThan:  the agents besides one, by short or full name (the last one standing, T90)", () => {
    expect(list.othersThan("aaa").map((it) => it.name)).toEqual(["work-bbb"]);
    expect(list.othersThan("work-bbb").map((it) => it.name)).toEqual([
      "work-aaa",
    ]);
    expect(list.othersThan("zzz")).toHaveLength(2);
  });

  test("done takes it off;  an unknown name throws, naming the ones running", () => {
    expect(list.done("aaa").name).toBe("work-aaa");
    expect(() => list.done("aaa")).toThrow(/running:  work-bbb/);
    expect(list.agents.map((it) => it.name)).toEqual(["work-bbb"]);
  });

  test("the file goes with the last agent", () => {
    list.done("bbb");
    expect(existsSync(list.file)).toBe(false);
    expect(list.agents).toEqual([]);
  });
});

describe("claims (epic-engine T77)", () => {
  test("an agent claims files, folders and globs;  another overlapping one is refused, naming who has it", () => {
    const list = new AgentList(checkout("claims"));
    list.add("one", "the pack", {
      files: ["./epic/src/components/__pack/", "src/util/string.ts"],
    });
    list.add("two", "the docs");
    expect(list.claims).toEqual([
      { name: "claims-one", path: "epic/src/components/__pack" },
      { name: "claims-one", path: "src/util/string.ts" },
    ]);
    expect(() =>
      list.claim("two", ["epic/src/components/__pack/epics.pack.js"]),
    ).toThrow(/claims-one has epic/);
    expect(() => list.claim("two", ["src/util/*.ts"])).toThrow(AgentListError);
    expect(list.claim("two", ["epic/src/tools/_assets/**"])).toEqual([
      "epic/src/tools/_assets/**",
    ]);
    expect(() =>
      list.add("three", "more", { files: ["src/util/string.ts"] }),
    ).toThrow(AgentListError);
    expect(list.agents.map((it) => it.name)).toEqual([
      "claims-one",
      "claims-two",
    ]);
  });

  test("claimOf():  who claims a file, the asking agent left out;  claims go with `done()`", () => {
    const list = new AgentList(checkout("claimed"));
    list.add("one", "the pack", { files: ["epic/src/tools/_assets/**"] });
    expect(list.claimOf("epic/src/tools/_assets/lazy/code.js")).toEqual({
      name: "claimed-one",
      claim: "epic/src/tools/_assets/**",
    });
    expect(
      list.claimOf("epic/src/tools/_assets/x.js", { except: "one" }),
    ).toBeUndefined();
    expect(list.claimOf("epic/src/tools/details.js")).toBeUndefined();
    list.done("one");
    expect(list.claimOf("epic/src/tools/_assets/x.js")).toBeUndefined();
  });
});

describe("done already (epic `epic-engine` I288)", () => {
  test("doneSaid():  the epic log's line for an agent that marked itself done;  none for one it never finished", () => {
    const root = checkout("said", { epic: true });
    const list = new AgentList(root);
    mkdirSync(join(root, "epics", "said", "parts"), { recursive: true });
    writeFileSync(
      join(root, "epics", "said", "parts", "log.html"),
      "<epic-event>Agent said-aaa done:  took\n 4m</epic-event><epic-event>Agent said-aaa done:  took 5m</epic-event>",
    );
    expect(list.doneSaid("aaa")).toBe("Agent said-aaa done: took 5m");
    expect(list.doneSaid("said-bbb")).toBeUndefined();
    expect(new AgentList(checkout("plain")).doneSaid("aaa")).toBeUndefined();
  });
});

describe("pause and resume (epic-engine T139)", () => {
  const SAVED = {
    at: "2026-11-22T12:00:00.000Z",
    session: "old",
    checkout: "/repo",
    next: "the tests",
    uncommitted: [],
    unclaimed: [],
    commits: [],
  };

  test("paused:  listed and guarding its files, but not running;  its notes wait;  done and set refuse", async () => {
    const list = new AgentList(checkout("paused"));
    list.add("one", "the fix", { files: ["src/one.ts"], taskId: "a1" });
    list.add("two", "the docs");
    await list.redirect("one", "keep it small");
    list.pause("one", SAVED);
    expect(list.running.map((it) => it.name)).toEqual(["paused-two"]);
    expect(list.untold).toEqual([]);
    expect(list.claimOf("src/one.ts")?.name).toBe("paused-one");
    expect(list.othersThan("two").map((it) => it.name)).toEqual(["paused-one"]);
    expect(() => list.done("one")).toThrow(/paused, not done/);
    expect(() => list.set("one", { status: "active" })).toThrow(
      /agents resume/,
    );
    expect(() => list.add("one", "again")).toThrow(/agents resume/);
    expect(list.done("one", { finished: true }).name).toBe("paused-one");
  });

  test("resume:  ONCE, the record cleared, started now, its task id kept only for the session that paused it", () => {
    const list = new AgentList(checkout("resumed"));
    for (const name of ["same", "other"]) {
      list.add(name, "work", { taskId: `${name}-id` });
      list.pause(name, SAVED);
    }
    const now = Date.parse("2026-11-22T13:00:00Z");
    expect(list.resume("same", { session: "old", now }).paused).toEqual(SAVED);
    expect(() => list.resume("same", { session: "old", now })).toThrow(
      /don't start it again/,
    );
    list.resume("other", { session: "new", now });
    const started = new Date(now).toISOString();
    expect(list.agents).toEqual([
      {
        name: "resumed-same",
        task: "work",
        status: "active",
        started,
        taskId: "same-id",
        resumedFrom: "the tests",
      },
      {
        name: "resumed-other",
        task: "work",
        status: "active",
        started,
        resumedFrom: "the tests",
      },
    ]);
  });
});
