import { appFolder } from "@ravel/db.ts";
import { dbFor, tableFor } from "@ravel/spacedb.ts";
import type { By, How, Total, Unit } from "./types.ts";

const APP = appFolder(import.meta)!;
const TOTALS = `${APP}_totals`;
const APPROVALS = `${APP}_approvals`;
const STOPPED = `${APP}_stopped`;
const WATCH = `${APP}_watch`;
const FIXES = `${APP}_fixes`;
let ready = false;

// Totals, approvals and stops are site-wide, whichever space the number lives in.
function db() {
  const handle = dbFor("main");
  if (!ready) {
    tableFor("main", TOTALS, "id TEXT PRIMARY KEY, metric TEXT NOT NULL, period_from TEXT NOT NULL, period_to TEXT NOT NULL, value REAL NOT NULL, by_kind TEXT NOT NULL, name TEXT NOT NULL, how TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL");
    handle.exec(`CREATE INDEX IF NOT EXISTS ${TOTALS}_by_metric ON ${TOTALS} (metric, period_from, period_to, at)`);
    tableFor("main", APPROVALS, "metric TEXT PRIMARY KEY, definition TEXT NOT NULL, person TEXT NOT NULL, at INTEGER NOT NULL");
    tableFor("main", STOPPED, "metric TEXT PRIMARY KEY, person TEXT NOT NULL, at INTEGER NOT NULL");
    tableFor("main", WATCH, "id TEXT PRIMARY KEY, metric TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL");
    tableFor("main", FIXES, "id TEXT PRIMARY KEY, metric TEXT NOT NULL, period_from TEXT NOT NULL, period_to TEXT NOT NULL, label TEXT NOT NULL, unit TEXT NOT NULL, before REAL NOT NULL, after REAL, reason TEXT NOT NULL");
    ready = true;
  }
  return handle;
}

export function uuidv7(now = Date.now()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 0; i < 6; i++) bytes[i] = Math.floor(now / 2 ** (8 * (5 - i))) % 256;
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

type Row = { id: string; metric: string; period_from: string; period_to: string; value: number; by_kind: By; name: string; how: How; note: string; at: number };

const toTotal = ({ period_from, period_to, by_kind, ...row }: Row): Total => ({ ...row, from: period_from, to: period_to, by: by_kind });

/** Every recorded total, oldest first, history included. */
export const allTotals = (): Total[] => (db().prepare(`SELECT * FROM ${TOTALS} ORDER BY at, id`).all() as Row[]).map(toTotal);

export function insertTotals(rows: Omit<Total, "id">[]) {
  const handle = db();
  const insert = handle.prepare(`INSERT INTO ${TOTALS} (id, metric, period_from, period_to, value, by_kind, name, how, note, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  handle.exec("BEGIN");
  try {
    for (const row of rows) insert.run(uuidv7(row.at), row.metric, row.from, row.to, row.value, row.by, row.name, row.how, row.note, row.at);
    handle.exec("COMMIT");
  } catch (error) {
    handle.exec("ROLLBACK");
    throw error;
  }
}

export const deletePersonTotals = (metric: string, from: string, to: string): number =>
  Number(db().prepare(`DELETE FROM ${TOTALS} WHERE metric = ? AND period_from = ? AND period_to = ? AND by_kind = 'person'`).run(metric, from, to).changes);

export type Stopped = { metric: string; person: string; at: number };

export const stoppedRows = (): Stopped[] => db().prepare(`SELECT metric, person, at FROM ${STOPPED} ORDER BY at`).all() as Stopped[];

export function saveStopped(metric: string, person: string, at: number) {
  db().prepare(`INSERT OR REPLACE INTO ${STOPPED} (metric, person, at) VALUES (?, ?, ?)`).run(metric, person, at);
}

export type Approval = { metric: string; definition: string; person: string; at: number };

export const approvals = (): Approval[] => db().prepare(`SELECT metric, definition, person, at FROM ${APPROVALS}`).all() as Approval[];

export const approvalOf = (metric: string): Approval | undefined =>
  db().prepare(`SELECT metric, definition, person, at FROM ${APPROVALS} WHERE metric = ?`).get(metric) as Approval | undefined;

export function saveApproval(metric: string, definition: string, person: string, at: number) {
  db().prepare(`INSERT OR REPLACE INTO ${APPROVALS} (metric, definition, person, at) VALUES (?, ?, ?, ?)`).run(metric, definition, person, at);
}

/** What the watch has done about each problem: "asked" Claude to fix it, or "told" the owner. */
export type Watched = { id: string; metric: string; state: "asked" | "told"; at: number };

export const watched = (): Watched[] => db().prepare(`SELECT id, metric, state, at FROM ${WATCH}`).all() as Watched[];

/** False when another run got there first. */
export const claimWatched = (row: Watched): boolean =>
  Number(db().prepare(`INSERT OR IGNORE INTO ${WATCH} (id, metric, state, at) VALUES (?, ?, ?, ?)`).run(row.id, row.metric, row.state, row.at).changes) === 1;

export const markTold = (id: string): boolean =>
  Number(db().prepare(`UPDATE ${WATCH} SET state = 'told' WHERE id = ? AND state = 'asked'`).run(id).changes) === 1;

export const markAsked = (id: string) => void db().prepare(`UPDATE ${WATCH} SET state = 'asked' WHERE id = ?`).run(id);

export const forgetWatched = (id: string) => void db().prepare(`DELETE FROM ${WATCH} WHERE id = ?`).run(id);

/** A number Claude was asked to fix: the figure it showed then, and `after` once the fix is read back and it changed. */
export type Fixed = { id: string; metric: string; from: string; to: string; label: string; unit: Unit; before: number; after: number | null; reason: string };

export const fixedRows = (): Fixed[] =>
  db().prepare(`SELECT id, metric, period_from AS "from", period_to AS "to", label, unit, before, after, reason FROM ${FIXES} ORDER BY rowid`).all() as Fixed[];

export function saveFixed(row: Fixed) {
  db().prepare(`INSERT OR REPLACE INTO ${FIXES} (id, metric, period_from, period_to, label, unit, before, after, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(row.id, row.metric, row.from, row.to, row.label, row.unit, row.before, row.after, row.reason);
}

export const takeFixed = (id: string): boolean => Number(db().prepare(`DELETE FROM ${FIXES} WHERE id = ?`).run(id).changes) === 1;
