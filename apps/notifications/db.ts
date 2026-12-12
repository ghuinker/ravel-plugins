import { db, ensureColumn, table } from "@ravel/db.ts";
import { state, userZone } from "@app/settings/api.ts";
import { settings } from "./settings.ts";
import { decide, type GateState, type Verdict } from "./rules.ts";
import { type NotificationType, typeById } from "./types.ts";
import { hourIn } from "../../lib/time.ts";

const LOG = table(import.meta, "log", "id INTEGER PRIMARY KEY, at INTEGER NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, sent INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT ''");

const hadInbox = (db.prepare(`PRAGMA table_info(${LOG})`).all() as { name: string }[]).some((column) => column.name === "read_at");
ensureColumn(LOG, "body", "TEXT NOT NULL DEFAULT ''");
ensureColumn(LOG, "path", "TEXT NOT NULL DEFAULT ''");
ensureColumn(LOG, "read_at", "INTEGER");
if (!hadInbox) db.exec(`UPDATE ${LOG} SET read_at = at`);

const KEEP = 300;
const kv = state(import.meta);
const key = (id: string) => `type.${id}`;

/** Per-type switch, or the type's default. */
export function typeEnabled(type: NotificationType): boolean {
  const saved = kv.get(key(type.id));
  return saved !== undefined ? saved === "1" : type.fallback;
}

export async function setTypeEnabled(id: string, on: boolean): Promise<boolean> {
  const type = await typeById(id);
  if (!type || type.asked) return false;
  kv.set(key(id), on ? "1" : "0");
  return true;
}

const stateAt = (at: number): GateState => ({
  paused: !settings.get("on"),
  quiet: settings.get("quiet"),
  quietStart: settings.get("quietStart"),
  quietEnd: settings.get("quietEnd"),
  hour: hourIn(userZone(), at),
  typeOn: typeEnabled,
});

export const verdictFor = async (typeId: string | undefined, at = Date.now()): Promise<Verdict> => decide(await typeById(typeId), stateAt(at));

export function logNotification(entry: { type: string; title: string; body?: string; path?: string; verdict: Verdict }) {
  db.prepare(`INSERT INTO ${LOG} (at, type, title, body, path, sent, reason) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(Date.now(), entry.type, entry.title, entry.body ?? "", entry.path ?? "", entry.verdict.send ? 1 : 0, entry.verdict.send ? "" : entry.verdict.reason);
  db.prepare(`DELETE FROM ${LOG} WHERE id <= (SELECT MAX(id) FROM ${LOG}) - ?`).run(KEEP);
}

export type LogRow = { id: number; at: number; type: string; title: string; body: string; path: string; sent: number; reason: string; read_at: number | null };

export const recentLog = (limit = 20) => db.prepare(`SELECT * FROM ${LOG} ORDER BY id DESC LIMIT ?`).all(limit) as LogRow[];


export const inbox = (limit = 20) => recentLog(limit);

export const unreadCount = () => (db.prepare(`SELECT COUNT(*) AS n FROM ${LOG} WHERE read_at IS NULL`).get() as { n: number }).n;

export const unreadIds = () => (db.prepare(`SELECT id FROM ${LOG} WHERE read_at IS NULL`).all() as { id: number }[]).map((r) => r.id);

export function markRead(ids: number[]) {
  const mark = db.prepare(`UPDATE ${LOG} SET read_at = ? WHERE id = ? AND read_at IS NULL`);
  const at = Date.now();
  for (const id of ids) if (Number.isInteger(id)) mark.run(at, id);
}
