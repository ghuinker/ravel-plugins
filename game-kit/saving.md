# Saving, items and money

Memory is lost on every restart, and publishing a change restarts the program.

| What | Where | When |
|---|---|---|
| A match in progress, positions | `quietDb()` | on each move, or every few seconds and in `stop()` |
| Items, in-game money | `quietDb()` | at once, in one transaction |
| Finished results, high scores that pages show | `db` | when they happen |

A write to `db` refreshes members' open pages, so keep frequent writes in `quietDb()`.

## A match

`store.ts`:

```ts
import { db, quietDb, table } from "@ravel/db.ts";

const RESULTS = table(import.meta, "results", "id INTEGER PRIMARY KEY, room TEXT, winner TEXT, at INTEGER");

const quiet = quietDb();
quiet.exec("CREATE TABLE IF NOT EXISTS duel_rooms (room TEXT PRIMARY KEY, state TEXT, updated INTEGER)");
quiet.prepare("DELETE FROM duel_rooms WHERE updated < ?").run(Date.now() - 24 * 3600_000);

export function load<S>(room: string): S | undefined {
  const row = quiet.prepare("SELECT state FROM duel_rooms WHERE room = ?").get(room) as { state: string } | undefined;
  return row && JSON.parse(row.state);
}

export function save(room: string, state: unknown) {
  quiet.prepare("INSERT OR REPLACE INTO duel_rooms (room, state, updated) VALUES (?, ?, ?)")
    .run(room, JSON.stringify(state), Date.now());
}

export function record(room: string, winner: string) {
  db.prepare(`INSERT INTO ${RESULTS} (room, winner, at) VALUES (?, ?, ?)`).run(room, winner, Date.now());
}

export const recent = () =>
  db.prepare(`SELECT room, winner FROM ${RESULTS} ORDER BY id DESC LIMIT 10`).all() as { room: string; winner: string }[];
```

## Items and money

`table()` makes tables in `db` only, so create quiet tables yourself, named after the app's folder.

`bag.ts`:

```ts
import { quietDb } from "@ravel/db.ts";

const quiet = quietDb();
quiet.exec("CREATE TABLE IF NOT EXISTS field_coins (who TEXT PRIMARY KEY, coins INTEGER NOT NULL CHECK (coins >= 0))");
quiet.exec("CREATE TABLE IF NOT EXISTS field_items (who TEXT, item TEXT, n INTEGER NOT NULL CHECK (n >= 0), PRIMARY KEY (who, item))");

function together(change: () => boolean): boolean {
  quiet.exec("BEGIN IMMEDIATE");
  try {
    const done = change();
    quiet.exec(done ? "COMMIT" : "ROLLBACK");
    return done;
  } catch (error) {
    quiet.exec("ROLLBACK");
    throw error;
  }
}

export const coinsOf = (who: string): number =>
  (quiet.prepare("SELECT coins FROM field_coins WHERE who = ?").get(who) as { coins: number } | undefined)?.coins ?? 0;

export const countOf = (who: string, item: string): number =>
  (quiet.prepare("SELECT n FROM field_items WHERE who = ? AND item = ?").get(who, item) as { n: number } | undefined)?.n ?? 0;

export function earn(who: string, coins: number) {
  quiet.prepare("INSERT INTO field_coins (who, coins) VALUES (?, ?) ON CONFLICT (who) DO UPDATE SET coins = coins + excluded.coins")
    .run(who, coins);
}

const put = (who: string, item: string) =>
  quiet.prepare("INSERT INTO field_items (who, item, n) VALUES (?, ?, 1) ON CONFLICT (who, item) DO UPDATE SET n = n + 1")
    .run(who, item);

export const buy = (who: string, item: string, price: number): boolean =>
  together(() => {
    const paid = quiet.prepare("UPDATE field_coins SET coins = coins - ? WHERE who = ? AND coins >= ?").run(price, who, price);
    if (!paid.changes) return false;
    put(who, item);
    return true;
  });

export const give = (from: string, to: string, item: string): boolean =>
  together(() => {
    const taken = quiet.prepare("UPDATE field_items SET n = n - 1 WHERE who = ? AND item = ? AND n > 0").run(from, item);
    if (!taken.changes) return false;
    put(to, item);
    return true;
  });
```

`bag.test.ts`:

```ts
import assert from "node:assert/strict";
import { buy, coinsOf, countOf, earn, give } from "./bag.ts";

Deno.test("nothing is spent or given twice", () => {
  earn("a", 5);
  assert.equal(buy("a", "hat", 4), true);
  assert.equal(buy("a", "hat", 4), false);
  assert.equal(coinsOf("a"), 1);
  assert.equal(give("a", "b", "hat"), true);
  assert.equal(give("a", "b", "hat"), false);
  assert.equal(countOf("b", "hat"), 1);
});
```

- A message names the thing to buy. Prices and rewards come from the program's own list.
- A trade between two people happens in one transaction, after both have agreed to the same offer. Changing the
  offer clears both agreements.
- `quietDb()` and `db` are two files, so one transaction cannot cover both. Keep what must change together in one.
- For real money, give what was bought when the payment service's webhook says it was paid (`.ravel/hooks.md`).
- A draft's program has its own empty `quietDb()`, so test data stays out of the live game.
