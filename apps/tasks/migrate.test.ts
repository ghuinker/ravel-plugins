import { assert, assertEquals } from "jsr:@std/assert@1";
import { DatabaseSync } from "node:sqlite";
import { migrateTodoToTasks } from "./migrate.ts";

const DB_URL = new URL("./db.ts", import.meta.url).href;

function oldSite(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE todo (id TEXT PRIMARY KEY, body TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '');
    CREATE UNIQUE INDEX todos_linked ON todo (source, ref) WHERE source != '';
    CREATE TRIGGER todos_good_id_insert BEFORE INSERT ON todo WHEN NEW.id NOT GLOB '[a-z]*' BEGIN SELECT RAISE(ABORT, 'bad id'); END;
    CREATE TRIGGER todos_good_id_update BEFORE UPDATE OF id ON todo WHEN NEW.id NOT GLOB '[a-z]*' BEGIN SELECT RAISE(ABORT, 'bad id'); END;
    INSERT INTO todo (id, body) VALUES ('b2', 'second'), ('a1', 'first');
    CREATE TABLE tags_items (kind TEXT NOT NULL, item_id TEXT NOT NULL, tag_id INTEGER NOT NULL, PRIMARY KEY (kind, item_id, tag_id));
    INSERT INTO tags_items VALUES ('todo', 'a1', 1), ('note', 'n1', 1), ('task', 'b2', 2), ('todo', 'b2', 2);
    CREATE TABLE tags_checks (kind TEXT NOT NULL, item_id TEXT NOT NULL, PRIMARY KEY (kind, item_id));
    INSERT INTO tags_checks VALUES ('todo', 'a1'), ('chat', 'c1');
    CREATE TABLE tags_proposals (id INTEGER PRIMARY KEY AUTOINCREMENT, items TEXT NOT NULL DEFAULT '[]');
    INSERT INTO tags_proposals (items) VALUES ('[{"kind":"todo","id":"a1"},{"kind":"note","id":"n1"}]');
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
    INSERT INTO settings VALUES ('settings.job-off.todo-sort', '1');
  `);
}

const rows = (db: DatabaseSync, sql: string) => db.prepare(sql).all();

Deno.test("an old todo table becomes tasks with its rows, order and tag links", () => {
  const db = new DatabaseSync(":memory:");
  oldSite(db);
  migrateTodoToTasks(db);
  assertEquals(rows(db, "SELECT id FROM tasks ORDER BY rowid").map((row) => row.id), ["b2", "a1"]);
  assertEquals(rows(db, "SELECT name FROM sqlite_master WHERE name LIKE 'todo%'"), []);
  assertEquals(rows(db, "SELECT kind, item_id, tag_id FROM tags_items ORDER BY kind, item_id"), [
    { kind: "note", item_id: "n1", tag_id: 1 },
    { kind: "task", item_id: "a1", tag_id: 1 },
    { kind: "task", item_id: "b2", tag_id: 2 },
  ]);
  assertEquals(rows(db, "SELECT kind FROM tags_checks ORDER BY kind").map((row) => row.kind), ["chat", "task"]);
  assertEquals(JSON.parse(String(rows(db, "SELECT items FROM tags_proposals")[0].items)), [{ kind: "task", id: "a1" }, { kind: "note", id: "n1" }]);
  assertEquals(rows(db, "SELECT key FROM settings").map((row) => row.key), ["settings.job-off.tasks-sort"]);
});

Deno.test("running the migration twice changes nothing more", () => {
  const db = new DatabaseSync(":memory:");
  oldSite(db);
  migrateTodoToTasks(db);
  const once = JSON.stringify([rows(db, "SELECT * FROM tasks"), rows(db, "SELECT * FROM tags_items"), rows(db, "SELECT * FROM settings")]);
  migrateTodoToTasks(db);
  assertEquals(JSON.stringify([rows(db, "SELECT * FROM tasks"), rows(db, "SELECT * FROM tags_items"), rows(db, "SELECT * FROM settings")]), once);
});

Deno.test("a fresh db is left alone", () => {
  const db = new DatabaseSync(":memory:");
  migrateTodoToTasks(db);
  assertEquals(rows(db, "SELECT name FROM sqlite_master"), []);
});

Deno.test("importing db.ts on an old site file renames the table and the new index and triggers enforce", async () => {
  const dir = await Deno.makeTempDir();
  try {
    await Deno.mkdir(`${dir}/main`);
    const old = new DatabaseSync(`${dir}/main/data.db`);
    oldSite(old);
    old.exec("INSERT INTO todo (id, body, source, ref) VALUES ('l1', 'linked', 'planit', 'x1')");
    old.close();
    const script = `
      const { db } = await import("@ravel/db.ts");
      const mod = await import(${JSON.stringify(DB_URL)});
      const tables = db.prepare("SELECT name FROM sqlite_master").all().map((r) => r.name);
      let badId = "";
      try { mod.addTask("x", "Bad-Id"); } catch (e) { badId = String(e.message); }
      let dupe = "";
      try { db.exec("INSERT INTO tasks (id, body, source, ref) VALUES ('l2', 'again', 'planit', 'x1')"); } catch (e) { dupe = String(e.message); }
      console.log(JSON.stringify({ tables, count: mod.listTasks().length, badId, dupe }));
    `;
    const out = await new Deno.Command(Deno.execPath(), {
      args: ["eval", "--config", new URL("../../deno.json", import.meta.url).pathname, "--unstable-bundle", script],
      env: { RAVEL_SPACES: dir },
      stdout: "piped",
      stderr: "piped",
    }).output();
    assert(out.success, new TextDecoder().decode(out.stderr));
    const result = JSON.parse(new TextDecoder().decode(out.stdout).trim().split("\n").pop()!);
    assert(result.tables.includes("tasks") && !result.tables.includes("todo"));
    assert(result.tables.includes("tasks_linked") && result.tables.includes("tasks_good_id_insert") && result.tables.includes("tasks_good_id_update"));
    assertEquals(result.count, 3);
    assert(/newId/.test(result.badId), result.badId);
    assert(/UNIQUE/i.test(result.dupe), result.dupe);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});

Deno.test("a fresh site creates tasks normally", async () => {
  const dir = await Deno.makeTempDir();
  try {
    const script = `
      const { db } = await import("@ravel/db.ts");
      const mod = await import(${JSON.stringify(DB_URL)});
      mod.addTask("hello", "h1");
      console.log(JSON.stringify(mod.listTasks().map((t) => t.id)));
    `;
    const out = await new Deno.Command(Deno.execPath(), {
      args: ["eval", "--config", new URL("../../deno.json", import.meta.url).pathname, "--unstable-bundle", script],
      env: { RAVEL_SPACES: dir },
      stdout: "piped",
      stderr: "piped",
    }).output();
    assert(out.success, new TextDecoder().decode(out.stderr));
    assertEquals(JSON.parse(new TextDecoder().decode(out.stdout).trim().split("\n").pop()!), ["h1"]);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});
