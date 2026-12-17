import { db, table } from "@ravel/db.ts";
import type { By, How, Total } from "./types.ts";

const TOTALS = table(import.meta, "totals", `
  id TEXT PRIMARY KEY,
  metric TEXT NOT NULL,
  period_from TEXT NOT NULL,
  period_to TEXT NOT NULL,
  value REAL NOT NULL,
  by_kind TEXT NOT NULL,
  name TEXT NOT NULL,
  how TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL
`);
db.exec(`CREATE INDEX IF NOT EXISTS ${TOTALS}_by_metric ON ${TOTALS} (metric, period_from, period_to, at)`);

const APPROVALS = table(import.meta, "approvals", `
  metric TEXT PRIMARY KEY,
  definition TEXT NOT NULL,
  person TEXT NOT NULL,
  at INTEGER NOT NULL
`);

export function uuidv7(now = Date.now()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 0; i < 6; i++) bytes[i] = Math.floor(now / 2 ** (8 * (5 - i))) % 256;
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

type Row = { id: string; metric: string; period_from: string; period_to: string; value: number; by_kind: By; name: string; how: How; note: string; at: number };

const toTotal = (row: Row): Total => ({
  id: row.id,
  metric: row.metric,
  from: row.period_from,
  to: row.period_to,
  value: row.value,
  by: row.by_kind,
  name: row.name,
  how: row.how,
  note: row.note,
  at: row.at,
});

/** Every recorded total, oldest first, history included. */
export function allTotals(): Total[] {
  return (db.prepare(`SELECT * FROM ${TOTALS} ORDER BY at, id`).all() as Row[]).map(toTotal);
}

export function insertTotals(rows: Omit<Total, "id">[]) {
  const insert = db.prepare(
    `INSERT INTO ${TOTALS} (id, metric, period_from, period_to, value, by_kind, name, how, note, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  db.exec("BEGIN");
  try {
    for (const row of rows) insert.run(uuidv7(row.at), row.metric, row.from, row.to, row.value, row.by, row.name, row.how, row.note, row.at);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function deletePersonTotals(metric: string, from: string, to: string): number {
  const result = db.prepare(`DELETE FROM ${TOTALS} WHERE metric = ? AND period_from = ? AND period_to = ? AND by_kind = 'person'`).run(metric, from, to);
  return Number(result.changes);
}

const STOPPED = table(import.meta, "stopped", `
  metric TEXT PRIMARY KEY,
  person TEXT NOT NULL,
  at INTEGER NOT NULL
`);

export type Stopped = { metric: string; person: string; at: number };

export const stoppedRows = (): Stopped[] => db.prepare(`SELECT metric, person, at FROM ${STOPPED} ORDER BY at`).all() as Stopped[];

export function saveStopped(metric: string, person: string, at: number) {
  db.prepare(`INSERT OR REPLACE INTO ${STOPPED} (metric, person, at) VALUES (?, ?, ?)`).run(metric, person, at);
}

export function deleteStopped(metric: string) {
  db.prepare(`DELETE FROM ${STOPPED} WHERE metric = ?`).run(metric);
}

export function approvals(): Map<string, string> {
  const rows = db.prepare(`SELECT metric, definition FROM ${APPROVALS}`).all() as { metric: string; definition: string }[];
  return new Map(rows.map((row) => [row.metric, row.definition]));
}

export function approvalOf(metric: string): { definition: string; person: string; at: number } | undefined {
  return db.prepare(`SELECT definition, person, at FROM ${APPROVALS} WHERE metric = ?`).get(metric) as
    | { definition: string; person: string; at: number }
    | undefined;
}

export function saveApproval(metric: string, definition: string, person: string, at: number) {
  db.prepare(
    `INSERT INTO ${APPROVALS} (metric, definition, person, at) VALUES (?, ?, ?, ?)
     ON CONFLICT(metric) DO UPDATE SET definition = excluded.definition, person = excluded.person, at = excluded.at`,
  ).run(metric, definition, person, at);
}
