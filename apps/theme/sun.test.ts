import assert from "node:assert/strict";
import { isNight, nextCrossing, sunTimes } from "./sun.ts";
import { placeOf } from "./zone-place.ts";

const minutes = (ms: number) => Math.round(ms / 60_000);

Deno.test("Denver sunrise and sunset in early November", () => {
  const at = Date.parse("2026-11-02T18:00:00Z"); // noon in Denver
  const { rise, set } = sunTimes(at, placeOf("America/Denver"));
  // about 6:30 and 4:45 MST, give or take a few minutes
  assert.ok(Math.abs(minutes(rise - Date.parse("2026-11-02T13:40:00Z"))) < 15, new Date(rise).toISOString());
  assert.ok(Math.abs(minutes(set - Date.parse("2026-11-02T23:55:00Z"))) < 15, new Date(set).toISOString());
});

Deno.test("it is night in Zurich when it is midday in Denver's night", () => {
  const at = Date.parse("2026-11-02T22:00:00Z"); // 3pm Denver, 11pm Zurich
  assert.equal(isNight(at, "America/Denver"), false);
  assert.equal(isNight(at, "Europe/Zurich"), true);
});

Deno.test("an unlisted zone falls back to its offset's meridian", () => {
  const place = placeOf("Asia/Kathmandu");
  assert.ok(Math.abs(place.lon - 86) < 3, String(place.lon));
});

Deno.test("the next crossing is the coming sunset by day and the coming sunrise by night", () => {
  const noon = Date.parse("2026-11-02T18:00:00Z");
  const { rise, set } = sunTimes(noon, placeOf("America/Denver"));
  assert.equal(nextCrossing(noon, "America/Denver"), set);
  const night = set + 3 * 3_600_000;
  const next = nextCrossing(night, "America/Denver");
  assert.ok(next > night && next - rise > 20 * 3_600_000 && next - rise < 28 * 3_600_000, new Date(next).toISOString());
  assert.equal(isNight(next - 1, "America/Denver"), true);
  assert.equal(isNight(next + 60_000, "America/Denver"), false);
});
