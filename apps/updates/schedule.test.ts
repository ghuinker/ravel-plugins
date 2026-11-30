import assert from "node:assert/strict";
import { nextRun } from "./schedule.ts";

Deno.test("the next run is 3:00 in the zone", () => {
  assert.equal(
    nextRun(new Date("2026-11-30T12:00:00Z"), "UTC")?.toISOString(),
    "2026-12-01T03:00:00.000Z",
  );
  assert.equal(
    nextRun(new Date("2026-11-30T12:00:00Z"), "America/Denver")?.toISOString(),
    "2026-12-01T10:00:00.000Z",
  );
});

Deno.test("an instant at 3:00 sharp waits for the next day", () => {
  assert.equal(
    nextRun(new Date("2026-12-01T03:00:00Z"), "UTC")?.toISOString(),
    "2026-12-02T03:00:00.000Z",
  );
});

Deno.test("daylight saving moves the UTC hour", () => {
  assert.equal(
    nextRun(new Date("2026-07-01T12:00:00Z"), "America/Denver")?.toISOString(),
    "2026-07-02T09:00:00.000Z",
  );
});
