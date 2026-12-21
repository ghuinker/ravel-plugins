import type { DatabaseSync } from "node:sqlite";

// Tasks used to be the Todo app: table `todo`, tag kind `todo`, job `todo-sort`. Runs before db.ts creates `tasks`, so a site that
// has the old table keeps its rows (a rename in place keeps ids and order) and its tag links; every step is a no-op once done.
const tablesNamed = (db: DatabaseSync): Set<string> =>
  new Set((db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((row) => row.name));

const hasColumn = (db: DatabaseSync, table: string, column: string) =>
  (db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all() as { name: string }[]).some((row) => row.name === column);

export function migrateTodoToTasks(db: DatabaseSync) {
  let tables = tablesNamed(db);
  if (tables.has("todo") && !tables.has("tasks")) {
    db.exec("DROP INDEX IF EXISTS todos_linked; DROP TRIGGER IF EXISTS todos_good_id_insert; DROP TRIGGER IF EXISTS todos_good_id_update");
    db.exec("ALTER TABLE todo RENAME TO tasks");
    tables = tablesNamed(db);
  }

  for (const name of ["tags_items", "tags_checks"]) {
    if (!tables.has(name) || !hasColumn(db, name, "kind")) continue;
    db.exec(`UPDATE OR IGNORE ${name} SET kind = 'task' WHERE kind = 'todo'; DELETE FROM ${name} WHERE kind = 'todo'`);
  }

  if (tables.has("tags_proposals") && hasColumn(db, "tags_proposals", "items")) {
    const rows = db.prepare("SELECT id, items FROM tags_proposals WHERE items LIKE '%todo%'").all() as { id: number; items: string }[];
    const save = db.prepare("UPDATE tags_proposals SET items = ? WHERE id = ?");
    for (const row of rows) {
      try {
        const items = JSON.parse(row.items) as { kind?: string }[];
        save.run(JSON.stringify(items.map((item) => (item?.kind === "todo" ? { ...item, kind: "task" } : item))), row.id);
      } catch { /* an unreadable items list stays as it is */ }
    }
  }

  if (tables.has("settings")) {
    db.exec("UPDATE OR IGNORE settings SET key = 'settings.job-off.tasks-sort' WHERE key = 'settings.job-off.todo-sort'; DELETE FROM settings WHERE key = 'settings.job-off.todo-sort'");
  }
}
