import assert from "node:assert/strict";
import { wallToInstant } from "@ravel/date.ts";
import { userZone } from "@ravel/settings.ts";
import { schedule } from "./refresh.ts";

const at = (wall: string) => wallToInstant(Date.parse(`${wall}Z`), userZone());
const next = (wall: string) => schedule(null, new Date(at(wall)))?.getTime();

Deno.test("forecasts run at 5, noon and 17 in the owner's zone", () => {
  assert.equal(next("2026-12-16T03:00:00"), at("2026-12-16T05:00:00"));
  assert.equal(next("2026-12-16T05:00:00"), at("2026-12-16T12:00:00"));
  assert.equal(next("2026-12-16T13:30:00"), at("2026-12-16T17:00:00"));
  assert.equal(next("2026-12-16T17:00:00"), at("2026-12-17T05:00:00"));
});
