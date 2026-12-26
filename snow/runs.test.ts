import { test } from "node:test";
import assert from "node:assert/strict";
import { oneArea, parseRunList, runKey, runMapSvg, straighten } from "./runs.ts";

const PAGE = `LIFTS\n7/24 OPEN\nMARY JANE\n\nCHALLENGER\n\n9:00 AM—4:00 PM\n\nCLOSED\n\nTRAILS\n11/171 OPEN\nSHOW CLOSED\nLEGEND\nGROOMING:\n\nGrooming\n\nMARY JANE\n\nARROWHEAD LOOP LOWER\n\nCLOSED\n\nPONY EXPRESS TRAIL\n\nOPEN\n\nEAGLE WIND\n\nBELLE FOURCHE\n\nCLOSED\n`;

test("run list names each trail with its status", () => {
  assert.deepEqual(parseRunList(PAGE), [
    { name: "ARROWHEAD LOOP LOWER", open: false }, { name: "PONY EXPRESS TRAIL", open: true }, { name: "BELLE FOURCHE", open: false },
  ]);
  assert.deepEqual(parseRunList("no list here"), []);
});

test("run keys ignore case, punctuation and a trailing Trail", () => {
  assert.equal(runKey("Pony Express Trail"), runKey("PONY EXPRESS"));
  assert.equal(runKey("Rail Yard®, including halfpipe"), "rail yard including halfpipe");
});

test("lift hours are kept and first and last chair come from the open lifts", async () => {
  const { chairHours } = await import("./runs.ts");
  const text = ["LIFTS", "2 / 3 OPEN", "Gondola", "9:00 AM - 4:00 PM", "OPEN", "Sunshine", "9:30 AM - 3:30 PM", "OPEN", "Elk", "8:00 AM - 5:00 PM", "CLOSED", "TRAILS", "1 / 1 OPEN", "Alpha", "OPEN"].join("\n");
  const { parseLiftList } = await import("./runs.ts");
  const lifts = parseLiftList(text);
  assert.deepEqual(lifts.map((lift) => lift.hours), ["9:00 AM - 4:00 PM", "9:30 AM - 3:30 PM", "8:00 AM - 5:00 PM"]);
  assert.deepEqual(chairHours(lifts.map((lift) => ({ name: lift.name, open: lift.open, hours: lift.hours ?? "" }))), { first: "9:00 AM", last: "4:00 PM" });
  assert.equal(chairHours([{ name: "x", open: true, hours: "" }]), null);
});

test("a map line keeps its bends and drops the points in between", () => {
  assert.deepEqual(straighten([[0, 0], [5, 0.4], [10, 0], [10, 6], [10, 12]]), [[0, 0], [10, 0], [10, 12]]);
  assert.deepEqual(straighten([[0, 0], [8, 0], [0, 0]]), [[0, 0], [8, 0], [0, 0]]);
});

test("map coordinates count from the corner of the picture", () => {
  const { value } = runMapSvg({ runs: [{ open: true, difficulty: "easy", name: "A", points: [[39.88, -105.77], [39.87, -105.76]] }], lifts: [], pins: [], open: 1, drawn: 1, unknown: false }) as unknown as { value: string };
  const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/.exec(value)!.map(Number);
  const spots = [...value.matchAll(/points="([^"]+)"/g)].flatMap((hit) => hit[1].split(" ").map((spot) => spot.split(",").map(Number)));
  assert.ok(spots.length > 0 && spots.every(([x, y]) => x >= 0 && x <= width && y >= 0 && y <= height));
});

test("a resort's map leaves out the lines of the next resort", () => {
  const line = (...points: [number, number][]) => ({ points });
  const run = line([39.49, -106.15], [39.48, -106.15]), lift = line([39.475, -106.15], [39.46, -106.14]), next = line([39.48, -106.07], [39.47, -106.06]);
  assert.deepEqual([...oneArea([39.5, -106.15], [next, lift, run])], [run, lift]);
  assert.equal(oneArea([39.5, -106.15], []).size, 0);
});
