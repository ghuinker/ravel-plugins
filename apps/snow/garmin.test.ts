import assert from "node:assert/strict";
import { distanceToSegment, followed, Grid, splitRoute } from "./garmin.ts";

Deno.test("distance to a segment is measured in meters", () => {
  const segment = { a: [40, -105] as [number, number], b: [40.001, -105] as [number, number] };
  assert.ok(Math.abs(distanceToSegment([40.0005, -105], segment, 40)) < 0.5);
  const off = distanceToSegment([40.0005, -105 + 0.0005], segment, 40);
  assert.ok(off > 35 && off < 45, `${off}`);
  assert.ok(Math.abs(distanceToSegment([40.002, -105], segment, 40) - 111.3) < 1, "past the end it is the distance to the end point");
});

Deno.test("a route splits into descents and climbs, and breaks where the watch lost track", () => {
  const route = { t: [0, 60, 120, 180, 900, 960], lat: [40, 40.0005, 40.001, 40.0008, 40.01, 40.0105], lon: [-105, -105, -105, -105, -105, -105], ele: [3000, 2990, 2980, 2990, 2900, 2890] };
  const split = splitRoute(route, 40);
  assert.equal(split.down.length, 3);
  assert.equal(split.up.length, 1);
  assert.equal(split.line.length, 2, "the 12-minute gap breaks the line");
});

Deno.test("a run counts as skied when half its points are near a descent", () => {
  const route = { t: [0, 60, 120], lat: [40, 40.001, 40.002], lon: [-105, -105, -105], ele: [3000, 2990, 2980] };
  const grid = new Grid(40);
  splitRoute(route, 40).down.forEach((segment) => grid.add(segment));
  const along = [[40.0002, -105.0001], [40.001, -105.0002], [40.0018, -105.0001]] as [number, number][];
  const beside = along.map(([lat, lon]) => [lat, lon + 0.003] as [number, number]);
  assert.equal(followed(along, grid, 45), true);
  assert.equal(followed(beside, grid, 45), false);
  assert.equal(followed([], grid, 45), false);
});
