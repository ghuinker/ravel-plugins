import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRunList, runKey } from "./runs.ts";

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
