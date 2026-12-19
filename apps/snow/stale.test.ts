import assert from "node:assert/strict";
import { STALE_MS, refreshIfStale } from "./stale.ts";

Deno.test("fresh or never-fetched data queues nothing", async () => {
  const now = Date.now();
  assert.equal(await refreshIfStale(now - STALE_MS + 60_000, now), false);
  assert.equal(await refreshIfStale(0, now), false);
});
