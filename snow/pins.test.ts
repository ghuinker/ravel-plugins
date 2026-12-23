import assert from "node:assert/strict";
import { db } from "@ravel/db.ts";
import { addResort, removeResort } from "./db.ts";
import { pinTrip } from "./trips.ts";

Deno.test("removing a resort drops the trips pinned to it", () => {
  const resort = addResort({ name: "Pine Ridge", lat: 39.9, lon: -105.8, base_ft: 9000, summit_ft: 12060 });
  pinTrip("event-1", resort.id);
  removeResort(resort.id);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM snow_trip_pins").get()!.n, 0);
});
