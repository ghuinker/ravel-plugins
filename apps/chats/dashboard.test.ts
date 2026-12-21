import assert from "node:assert/strict";
import { heatGrid, heatLevel, weekCounts } from "./heat.ts";
import { appsAside } from "./dashboard.ts";
import type { ChatRow } from "@ravel/chats.ts";

Deno.test("heat grid is 12 weeks ending today, with levels", () => {
  const grid = heatGrid({ "2026-10-27": 4 }, "2026-10-27");
  assert.equal(grid.length, 12);
  assert.equal(grid[11][0]?.day, "2026-10-26"); // weeks start on Monday
  assert.equal(grid[11][1]?.count, 4);
  assert.equal(grid[11][2], null);
  assert.deepEqual([heatLevel(0, 4), heatLevel(1, 4), heatLevel(4, 4)], [0, 1, 4]);
});

Deno.test("week counts split the last 14 days", () => {
  const now = Date.parse("2026-11-01T12:00:00Z");
  const at = (days: number) => new Date(now - days * 86_400_000).toISOString();
  assert.deepEqual(weekCounts([at(1), at(6), at(8), at(20)], now), { thisWeek: 2, lastWeek: 1 });
});

Deno.test("the apps panel lists the apps chats changed most", () => {
  const row = (touched: string[]) => ({ touched }) as unknown as ChatRow;
  const out = String(appsAside([row(["habits", "notes"]), row(["habits"])]).value);
  assert.ok(out.indexOf("habits") < out.indexOf("notes"));
  assert.ok(appsAside([]).value.includes("Chats that edit the site"));
});
