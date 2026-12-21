import assert from "node:assert/strict";
import { hasTag, isBlank, hint, listHTML, matches, noTags, parseLines, splitLines, sectionOf, subtasks, toggle, setNotes, toggleTag, withPhotos, type TaskItem, type Tasks } from "./list.ts";

/** Tasks with only the fields a test needs. */
const asTasks = (items: Record<string, Partial<TaskItem>>) => items as Tasks;

const WED = "2026-10-21";
const AT = 1_000_000;

const item = (fields: Record<string, unknown> = {}) => ({
  body: "task", done: false, due: "", soft: false, repeat: "", priority: 1, notes: "", lane: "someday", auto: false, created: 1, updated: 1, ...fields,
});

Deno.test("a list splits into low-priority tasks, with indented lines as subtasks", () => {
  const entries = splitLines("TASKS\n- buy groceries\n- [ ] update thing\n  - milk\n  - eggs\nBuild X Wed\n!", WED, AT);
  assert.deepEqual(entries.map((entry) => entry.body), ["buy groceries", "update thing", "Build X"]);
  assert.deepEqual(entries.map((entry) => entry.priority), [0, 0, 1]);
  assert.equal(entries[1].notes, "- [ ] milk\n- [ ] eggs");
  assert.equal(entries[2].due, WED);
  assert.ok(entries[0].created > entries[1].created);
});

Deno.test("a photo in a pasted list stays in the first task's notes", () => {
  const entries = splitLines("milk\neggs\n![](/private/uploads/a.jpg)", WED, AT);
  assert.deepEqual(entries.map((entry) => entry.body), ["milk", "eggs"]);
  assert.deepEqual(entries.map((entry) => entry.notes), ["![](/private/uploads/a.jpg)", ""]);
});

Deno.test("several pasted lines are one unsorted task: first line the title, the rest its notes", () => {
  const [task, ...more] = parseLines("Chat keeps failing\nError: boom at line 3\n  - stack frame\nbuy milk", WED, AT);
  assert.equal(more.length, 0);
  assert.equal(task.body, "Chat keeps failing");
  assert.equal(task.notes, "Error: boom at line 3\n  - stack frame\nbuy milk");
  assert.equal(task.lane, "unsorted");
  assert.equal(task.priority, 1);
});

Deno.test("one typed task is normal priority, and ! makes it high", () => {
  assert.equal(parseLines("buy milk", WED)[0].priority, 1);
  assert.equal(parseLines("call mom !", WED)[0].priority, 2);
  assert.equal(parseLines("a\nb on Fri", WED).length, 1);
  assert.equal(hint("Plan date before Monday", WED), "by Mon");
  assert.equal(hint("a\nb", WED), "rest goes in notes");
});

Deno.test("tasks sort into high priority, unsorted, today, upcoming, someday or done", () => {
  const sections = [item({ due: WED }), item({ due: "2026-10-28" }), item({ due: "2026-10-30" }), item(), item({ priority: 2 }), item({ done: true }), item({ due: "2026-10-01" }), item({ lane: "unsorted" }), item({ lane: "soon" }), item({ due: "2026-12-20" })]
    .map((task) => sectionOf(task, WED));
  assert.deepEqual(sections, ["today", "week", "someday", "someday", "priority", "done", "overdue", "unsorted", "today", "someday"]);
});

Deno.test("checking a repeating task moves it on and clears its subtasks; other tasks finish", () => {
  const tasks = { a: item({ due: WED, repeat: "week:1", notes: "- [x] one\n- [ ] two" }), b: item() };
  toggle(tasks, "a", WED);
  assert.equal(tasks.a.due, "2026-10-28");
  assert.equal(tasks.a.done, false);
  assert.deepEqual(subtasks(tasks.a.notes), { done: 0, total: 2 });
  toggle(tasks, "b", WED);
  assert.equal(tasks.b.done, true);
});

Deno.test("the page lists every section in order, escapes text", () => {
  const tasks = {
    a: item({ body: "<img src=x onerror=alert(1)>", due: "2026-10-22" }),
    b: item({ body: "old", due: "2026-10-01" }),
    c: item({ body: "groceries" }),
  };
  const out = listHTML(tasks, WED);
  assert.ok(!out.includes("<img"));
  assert.ok(!out.includes("Thursday, Oct 22"));
  const order = ["Overdue", "Today", "Upcoming", "Someday"].map((title) => out.indexOf(`<span>${title}</span><span`));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(!out.includes("<span>Done</span>"));
  assert.match(listHTML({}, WED), /Nothing due today/);
});

Deno.test("filters match by tag (all, none or any one of its tags) and by text in the title or notes", () => {
  const gutters = { body: "Clean gutters", notes: "ladder in garage", tags: [{ id: 3, label: "🏠 House" }, { id: 5, label: "🛠️ Garage" }] };
  const loose = { body: "Buy milk", notes: "" };
  assert.equal(matches(gutters, {}), true);
  assert.equal(matches(loose, { tag: 0 }), true);
  assert.equal(matches(gutters, { tag: 0 }), false);
  assert.equal(matches(gutters, { tag: 3 }), true);
  assert.equal(matches(gutters, { tag: 5 }), true); // a task with several tags shows under each
  assert.equal(matches(gutters, { tag: 4 }), false);
  assert.equal(matches(loose, { tag: 3 }), false);
  assert.equal(matches(gutters, { query: " LADDER " }), true);
  assert.equal(matches(loose, { query: "ladder" }), false);
});

Deno.test("checking the last subtask finishes the task; unchecking one does not", () => {
  const tasks = { a: item({ notes: "- [x] one\n- [ ] two" }), b: item({ notes: "- [ ] one\n- [ ] two" }) };
  setNotes(tasks, "b", "- [x] one\n- [ ] two", { done: true });
  assert.equal(tasks.b.done, false);
  setNotes(tasks, "a", "- [x] one\n- [x] two", { done: true });
  assert.equal(tasks.a.done, true);
  setNotes(tasks, "a", "- [x] one\n- [ ] two", { done: false });
  assert.equal(tasks.a.done, true);
});

Deno.test("the task sheet shows and changes a task's tags in place", () => {
  const tasks = asTasks({ a: { body: "Clean gutters", tags: [] } });
  assert.equal(toggleTag(tasks, "a", 1, "🏠 House", 2), "on");
  assert.equal(toggleTag(tasks, "ghost", 1, "🏠 House", 2), "full");
  assert.equal(hasTag(tasks, "a", 1), true);
  assert.equal(noTags(tasks, "a"), false);
  assert.equal(toggleTag(tasks, "a", 0, "", 2), "off");
  assert.equal(noTags(tasks, "a"), true);
});

Deno.test("isBlank is true only for an untouched New task", () => {
  const blank = { body: "New task", done: false, priority: 1, notes: "", due: "", soft: false, repeat: "", tags: [] };
  const tasks = asTasks({ a: { ...blank }, b: { ...blank, notes: "x" }, c: { ...blank, body: "Milk" } });
  assert.deepEqual([isBlank(tasks, "a"), isBlank(tasks, "b"), isBlank(tasks, "c")], [true, false, false]);
});

Deno.test("photos picked for a new task go on their own lines in its notes", () => {
  assert.equal(withPhotos({ notes: "see this\n" }, ["private/uploads/a/1.jpg"]).notes, "see this\n![](/private/uploads/a/1.jpg)");
  assert.equal(withPhotos({ notes: "" }, ["private/uploads/a/1.jpg"]).notes, "![](/private/uploads/a/1.jpg)");
  assert.equal(withPhotos({ notes: "as is" }, []).notes, "as is");
});
