import assert from "node:assert/strict";
import { approve, claude, daily, fresh, markOf, metric, opts, owner, person, total, TODAY } from "./testkit.ts";
import { loadChecks, pushReply, recordTotals, type Options } from "./api.ts";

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
      assert.ok(error.message.includes("Total 3: from must be a date like 2026-01-01."));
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

Deno.test("a visitor gets no marks, summary or list", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const checks = await loadChecks({ owner: false, at: owner.at }, "2026-01-01", "2026-12-16", opts(m));
  assert.equal(checks.mark(m.key), undefined);
  assert.equal(checks.summary([m.key]), undefined);
  assert.deepEqual(checks.all(), []);
});

Deno.test("numbers an app keeps without a check are listed", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o: Options = { apps: [{ app, metrics: [m], stored: [`${app}.sqls`, `${app}.revenue`] }], today: TODAY };
  const checks = await loadChecks(owner, "2026-01-01", "2026-12-16", o);
  assert.deepEqual(checks.withoutCheck(), [{ app, name: `${app}.revenue` }]);
});

Deno.test("pushReply says what passed, names each problem with its own fix, lists missing totals with an example, and ends with the rule", async () => {
  const app = fresh();
  const good = metric(app, "good");
  const off = metric(app, "sqls", { days: daily("2026-01-01", "2026-12-16", 8) });
  const none = metric(app, "none");
  const o = opts(good, off, none);
  await approve(o, good.key, off.key, none.key);
  await recordTotals([total(good, "2026-01-01", "2026-11-30", 3340), { ...total(off, "2026-01-01", "2026-11-30", 2788), note: "SQL list" }], claude, o);
  const lines = (await pushReply(app, "2026-01-01", "2026-12-16", o)).split("\n");
  assert.equal(lines[0], `Checks for ${app}, 2026-01-01 to 2026-12-16: 1 of 3 numbers matched the source, 1 needs a look, 1 not checked yet.`);
  assert.equal(lines[1], `- sqls (${app}.sqls): For 2026-01-01 to 2026-11-30 the site says 2,672 and the source total is 2,788 (off by 116), sent by Claude from a report: SQL list. Pull sqls again from the report for those dates and send it again, with 0 for any day that had none.`);
  assert.equal(lines[2], `No total yet, or only part covered: none (${app}.none) is missing 2026-01 to 2026-11.`);
  assert.equal(
    lines[3],
    `Send one total per number per finished month in the "totals" argument, taken from the source's own count or report. Do not add up the rows you are sending. One total looks like this: {"metric":"${app}.none","from":"2026-01-01","to":"2026-01-31","value":<the source's own total>,"how":"report","note":"<which list or report>"}`,
  );
  assert.equal(lines[4], "Never change a number to make it match.");
  assert.equal(lines.length, 5);
  assert.equal(await pushReply("nothing", "2026-01-01", "2026-12-16", o), "No checks are set up for nothing. Never change a number to make it match.");
});
