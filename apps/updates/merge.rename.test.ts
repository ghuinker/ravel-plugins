// Needs to run git: `deno test -A apps/updates`.
import assert from "node:assert/strict";
import { readInstalled } from "./installed.ts";
import { renameApp, rewriteWords, specifierRewriter } from "./renames.ts";
import { updateSpace } from "./space.ts";
import { canRun, deps, git, LINES, put, read, space, Upstream } from "./gitkit.ts";

const head = (name: string, lines: string) => `import { a } from "@app/${name}/api.ts";\n${lines}`;

Deno.test({
  name: "an app renamed upstream moves with its owner edits, and the owner's code follows",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({
      "apps/todo/x.ts": head("todo", LINES),
      "apps/todo/api.ts": "export const a = 1;\n",
      "apps/todo/chat.ts": "export const todoHook = 1;\n",
      "apps/todo/gone.ts": "g\n",
    });
    const root = space(up, base, { apps: { todo: { base } } }, {
      "apps/todo/x.ts": head("todo", LINES.replace("five", "FIVE")),
      "apps/todo/api.ts": "export const a = 1;\n",
      "apps/todo/chat.ts": "export const todoHook = 1;\n",
      "apps/todo/gone.ts": "g\n",
      "apps/owner/index.ts": 'import { a, addTodo, type Todo } from "@app/todo/api.ts";\nimport { b } from "../todo/db.ts";\nconst note = "see @app/todo/ here";\naddTodo({} as Todo);\n',
      "app.ts": 'import { todoHook } from "./apps/todo/chat.ts";\nexport const chat = { beforeSend: [todoHook] };\n',
    });
    const next = up.commit({
      "apps/todo/x.ts": null,
      "apps/todo/api.ts": null,
      "apps/todo/chat.ts": null,
      "apps/todo/gone.ts": null,
      "apps/tasks/x.ts": head("tasks", LINES.replace("one", "ONE")),
      "apps/tasks/api.ts": "export const a = 1;\n",
      "apps/tasks/chat.ts": "export const taskHook = 1;\n",
      "apps/tasks/new.ts": "n\n",
      "renames.json": JSON.stringify({ todo: { to: "tasks", words: { todoHook: "taskHook", addTodo: "addTask", Todo: "Task" } } }),
    });
    const run = deps(root);
    const report = await updateSpace(root, run);
    assert.deepEqual(report.failed, []);
    assert.throws(() => read(root, "apps/todo/x.ts"));
    assert.equal(read(root, "apps/tasks/x.ts"), head("tasks", "ONE\ntwo\nthree\nfour\nFIVE\n"));
    assert.equal(read(root, "apps/tasks/chat.ts"), "export const taskHook = 1;\n");
    assert.equal(read(root, "apps/tasks/new.ts"), "n\n");
    assert.throws(() => read(root, "apps/tasks/gone.ts"));
    const installed = readInstalled(root)!;
    assert.deepEqual(Object.keys(installed.apps), ["tasks"]);
    assert.equal(installed.apps.tasks.base, next);
    assert.equal(
      read(root, "apps/owner/index.ts"),
      'import { a, addTask, type Task } from "@app/tasks/api.ts";\nimport { b } from "../tasks/db.ts";\nconst note = "see @app/todo/ here";\naddTask({} as Task);\n',
    );
    assert.equal(read(root, "app.ts"), 'import { taskHook } from "./apps/tasks/chat.ts";\nexport const chat = { beforeSend: [taskHook] };\n');
    assert.deepEqual(run.tested, ["tasks"]);
    assert.equal(git(root, "status", "--porcelain"), "");
  },
});

Deno.test({
  name: "a renamed app whose update failed still merges across the rename on the next run",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({ "apps/todo/x.ts": LINES });
    const root = space(up, base, { apps: { todo: { base } } }, { "apps/todo/x.ts": LINES.replace("five", "FIVE") });
    up.commit({ "apps/todo/x.ts": null, "apps/tasks/x.ts": LINES.replace("one", "ONE"), "renames.json": JSON.stringify({ todo: { to: "tasks" } }) });
    const failing = await updateSpace(root, deps(root, { test: () => Promise.resolve({ ok: false, out: "boom" }) }));
    assert.match(failing.failed[0].reason, /tests failed/);
    assert.equal(readInstalled(root)!.apps.tasks.base, base);
    up.commit({ "apps/tasks/y.ts": "y\n" });
    const report = await updateSpace(root, deps(root));
    assert.deepEqual(report.failed, []);
    assert.equal(read(root, "apps/tasks/x.ts"), "ONE\ntwo\nthree\nfour\nFIVE\n");
    assert.equal(read(root, "apps/tasks/y.ts"), "y\n");
  },
});

Deno.test({
  name: "an owner who already has the new folder is not moved over it",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({ "apps/todo/x.ts": "x\n" });
    const root = space(up, base, { apps: { todo: { base } } }, { "apps/todo/x.ts": "x\n", "apps/tasks/mine.ts": "m\n" });
    up.commit({ "renames.json": JSON.stringify({ todo: { to: "tasks" } }), "apps/tasks/x.ts": "x\n", "apps/todo/x.ts": null });
    await updateSpace(root, deps(root));
    assert.equal(read(root, "apps/tasks/mine.ts"), "m\n");
    assert.deepEqual(Object.keys(readInstalled(root)!.apps), ["todo"]);
  },
});

Deno.test("renameApp finds the folder in any space and leaves the rest alone", () => {
  const root = Deno.makeTempDirSync();
  put(root, {
    "spaces/main/apps/todo/a.ts": 'export * from "../todo/b.ts";\n',
    "spaces/work/apps/planit/x.ts": 'import("@app/todo/api.ts");\nimport "/apps/todo/z.ts";\n',
    "lib/l.ts": 'import { q } from "@app/other/api.ts";\n',
  });
  const touched = renameApp(root, "todo", { to: "tasks" })!;
  assert.deepEqual(touched.sort(), ["spaces/main/apps/tasks", "spaces/main/apps/todo", "spaces/work/apps/planit/x.ts"]);
  assert.equal(read(root, "spaces/main/apps/tasks/a.ts"), 'export * from "../tasks/b.ts";\n');
  assert.equal(read(root, "spaces/work/apps/planit/x.ts"), 'import("@app/tasks/api.ts");\nimport "/apps/tasks/z.ts";\n');
  assert.equal(read(root, "lib/l.ts"), 'import { q } from "@app/other/api.ts";\n');
  assert.equal(renameApp(root, "todo", { to: "tasks" }), null);
});

Deno.test("specifier and word rewriting touch only what they name", () => {
  const rewrite = specifierRewriter("todo", "tasks");
  assert.equal(rewrite('const s = "@app/todo/x"; import a from "@app/todo/x.ts";'), 'const s = "@app/todo/x"; import a from "@app/tasks/x.ts";');
  assert.equal(rewrite('import a from "../../todo/x.ts"; import b from "./todos/x.ts";'), 'import a from "../../tasks/x.ts"; import b from "./todos/x.ts";');
  assert.equal(rewriteWords("todoHook mytodoHook todoHook2", { todoHook: "taskHook" }), "taskHook mytodoHook todoHook2");
});
