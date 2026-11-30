import { test } from "node:test";
import assert from "node:assert/strict";
import { copperHours, parseBigSky, parseCopper } from "./feeds.ts";

test("Copper's feed keeps downhill trails and reads lift hours", () => {
  const feed = parseCopper(
    [{ name: "Far East", type: "alpine_trail", status: "closed" }, { name: "Union Meadows", type: "alpine_trail", status: "open" }, { name: "Loop", type: "hiking_trail", status: "open" }],
    [{ name: "Super Bee", status: "open", hours: "9A-4P" }],
  );
  assert.deepEqual(feed.runList, [{ name: "Far East", open: false }, { name: "Union Meadows", open: true }]);
  assert.deepEqual(feed.liftList, [{ name: "Super Bee", open: true, hours: "9:00 AM - 4:00 PM" }]);
  assert.equal(copperHours("9:30A-3P"), "9:30 AM - 3:00 PM");
  assert.equal(copperHours(""), "");
});

test("Big Sky's feed lists every area's trails and lifts", () => {
  const feed = parseBigSky({ facilities: { areas: { area: [
    { name: "A", trails: { trail: [{ name: "Middle River", status: "Open" }, { name: "Swift Bear", status: "Closed" }] }, lifts: { lift: [{ name: "Cascade 3", status: "Open", openTime: "09:00", closeTime: "16:00" }] } },
    { name: "B", trails: { trail: null }, lifts: { lift: [] } },
  ] } } });
  assert.deepEqual(feed.runList, [{ name: "Middle River", open: true }, { name: "Swift Bear", open: false }]);
  assert.deepEqual(feed.liftList, [{ name: "Cascade 3", open: true, hours: "9:00 AM - 4:00 PM" }]);
  assert.deepEqual(parseBigSky({}).runList, []);
});
