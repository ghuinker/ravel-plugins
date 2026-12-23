import assert from "node:assert/strict";
import { approve, claude, fresh, markOf, metric, opts, total } from "./testkit.ts";
import { removeTotal, recordTotals } from "./totals.ts";

Deno.test("totals for an unfinished period are refused, and bad rows write nothing", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await assert.rejects(recordTotals([total(m, "2026-12-01", "2026-12-17", 5)], claude, o), /ends on 2026-12-17, which is not over yet \(today is 2026-12-17\)/);
  await assert.rejects(
    recordTotals([total(m, "2026-01-01", "2026-01-31", 310), { ...total(m, "2026-02-01", "2026-02-28", 1), metric: "nope.x" }, { ...total(m, "2026-02-30", "2026-03-01", 1) }, { ...total(m, "2026-03-01", "2026-03-31", NaN) }], claude, o),
    (error: Error) => {
      assert.ok(error.message.startsWith("Nothing was saved."));
      assert.ok(error.message.includes(`Total 2: "nope.x" is not a number with a check. Known: ${m.key}.`));
      assert.ok(error.message.includes("Total 3: from must be a date like 2026-01-01, not \"2026-02-30\"."));
      assert.ok(error.message.includes("Total 4: value must be a number."));
      return true;
    },
  );
  await approve(o, m.key);
  assert.equal((await markOf(o, m, "2026-01-01", "2026-01-31")).gaps.length, 0, "the good first row was not written");
  await assert.rejects(recordTotals([total(m, "2026-01-01", "2026-01-31", 310)], { by: "person", name: " " }, o), /needs their name/);
  await assert.rejects(recordTotals([], claude, o), /at least one total/);
});

Deno.test("sending the same total again changes nothing, and history is kept for a new value", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  const row = total(m, "2026-01-01", "2026-01-31", 310);
  assert.deepEqual(await recordTotals([row], claude, o), { saved: 1, unchanged: 0 });
  assert.deepEqual(await recordTotals([row], claude, o), { saved: 0, unchanged: 1 });
  assert.deepEqual(await recordTotals([{ ...row, value: 300 }], claude, { ...o, at: Date.now() + 40 }), { saved: 1, unchanged: 0 });
  await approve(o, m.key);
  const mark = await markOf(o, m, "2026-01-01", "2026-01-31");
  assert.equal(mark.gaps[0].total, 300, "the newest total is the one compared");
});

Deno.test("removing takes back only a person's total", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await recordTotals([total(m, "2026-01-01", "2026-01-31", 310)], claude, o);
  await recordTotals([total(m, "2026-01-01", "2026-01-31", 300)], { by: "person", name: "Dana" }, o);
  assert.equal(removeTotal(m.key, "2026-01-01", "2026-01-31"), 1);
  assert.equal((await markOf(o, m, "2026-01-01", "2026-01-31")).gaps[0].total, 310);
});

Deno.test("money totals arrive in dollars, are kept in cents and match within a dollar", async () => {
  const app = fresh();
  const m = metric(app, "revenue", { unit: "money", value: () => 1234567 });
  const o = opts(m);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 12345.67)], claude, o);
  let mark = await markOf(o, m);
  assert.equal(mark.gaps[0].total, 1234567);
  assert.equal(mark.tolerance, 100);
  assert.equal(mark.status, "unchecked", "not approved yet");
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 12346.67)], claude, { ...o, at: Date.now() + 10 });
  assert.equal((await markOf(o, m)).gaps[0].ok, true, "a dollar is within tolerance");
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 12346.68)], claude, { ...o, at: Date.now() + 20 });
  mark = await markOf(o, m);
  assert.equal(mark.status, "off");
  assert.equal(mark.name, "revenue: off by $1.01");
});
