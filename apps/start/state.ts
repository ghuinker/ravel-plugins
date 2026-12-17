import { db, table } from "@ravel/db.ts";

const STATE = table(import.meta, "state", `
  member TEXT NOT NULL,
  key TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (member, key)
`);

export function mark(member: string, key: string, at = Date.now()) {
  db.prepare(`INSERT OR IGNORE INTO ${STATE} (member, key, at) VALUES (?, ?, ?)`).run(member, key, at);
}

export function has(member: string, key: string): boolean {
  return !!db.prepare(`SELECT 1 FROM ${STATE} WHERE member = ? AND key = ?`).get(member, key);
}

/** Step ids this member has ticked by hand. */
export function ticked(member: string): Set<string> {
  const rows = db.prepare(`SELECT key FROM ${STATE} WHERE member = ? AND key LIKE 'done:%'`).all(member) as { key: string }[];
  return new Set(rows.map((row) => row.key.slice(5)));
}

/** Personal step ids this member has opened. */
export function started(member: string): Set<string> {
  const rows = db.prepare(`SELECT key FROM ${STATE} WHERE member = ? AND key LIKE 'started:%'`).all(member) as { key: string }[];
  return new Set(rows.map((row) => row.key.slice(8)));
}
