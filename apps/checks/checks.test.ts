import assert from "node:assert/strict";
import { approve, claude, daily, fresh, markOf, metric, opts, owner, person, total, TODAY } from "./testkit.ts";
import { loadChecks, noDoubleCount, noMissingDays, partsAddUp, recordTotals, sameAs, sameDates, type Options } from "./api.ts";

Deno.test("a number with no total is unchecked, and a finished month gives it a reason", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await approve(o, m.key);
  const mark = await markOf(o, m);
  assert.equal(mark.status, "unchecked");
  assert.equal(mark.reason, "No total yet");
  const dec = await markOf(o, m, "2026-12-01", "2026-12-16");
  assert.equal(dec.reason, "Month not finished");
});

Deno.test("a total that agrees makes a number matched through the last finished month", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3340)], claude, o);
  const mark = await markOf(o, m);
  assert.equal(mark.status, "matched");
  assert.equal(mark.through, "2026-11-30");
  assert.equal(mark.name, "sqls: matches the source through 2026-11-30");
  assert.equal(mark.gaps[0].gap, 0);
});

Deno.test("a total that differs makes it off and every period keeps its gap", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3450), total(m, "2026-10-01", "2026-10-31", 310)], claude, o);
  const mark = await markOf(o, m);
  assert.equal(mark.status, "off");
  assert.equal(mark.gaps.length, 2);
  assert.deepEqual(mark.gaps.map((gap) => gap.gap), [-110, 0]);
  assert.equal(mark.name, "sqls: off by 110");
});

Deno.test("status order: problem beats off beats unchecked beats matched", async () => {
  const app = fresh();
  const days = daily("2026-01-01", "2026-12-16");
  const delete1 = { ...days };
  for (const day of ["2026-03-04", "2026-03-05", "2026-03-06"]) delete delete1[day];
  const good = metric(app, "good", { days });
  const off = metric(app, "off", { days });
  const none = metric(app, "none", { days });
  const bad = metric(app, "bad", { days: delete1, rules: [noMissingDays((from, to) => Object.keys(delete1).filter((d) => d >= from && d <= to))] });
  const o = opts(good, off, none, bad);
  await approve(o, good.key, off.key, none.key, bad.key);
  await recordTotals([total(good, "2026-01-01", "2026-11-30", 3340), total(off, "2026-01-01", "2026-11-30", 1), total(bad, "2026-01-01", "2026-11-30", 3330)], claude, o);
  const checks = await loadChecks(owner, "2026-01-01", "2026-12-16", o);
  assert.deepEqual(checks.all().map((mark) => mark.status), ["problem", "off", "unchecked", "matched"]);
  assert.equal(checks.summary([good.key, off.key, bad.key, none.key]), "2 numbers to check");
  assert.equal(checks.summary([good.key, none.key]), undefined);
});

Deno.test("partial coverage stays unchecked and says what is missing", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-03-31", 900)], claude, o);
  const mark = await markOf(o, m);
  assert.equal(mark.status, "unchecked");
  assert.match(mark.reason!, /^Only partly covered: 8 of 11 finished months/);
  await recordTotals([total(m, "2026-04-01", "2026-11-30", 2440)], claude, o);
  assert.equal((await markOf(o, m)).status, "matched");
});

Deno.test("a total outside the viewed range is not used", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 1)], claude, o);
  const oct = await markOf(o, m, "2026-10-01", "2026-10-31");
  assert.equal(oct.status, "unchecked");
  assert.equal(oct.reason, "No total yet");
  assert.deepEqual(oct.gaps, []);
});

Deno.test("a person's total wins over Claude's, and a disagreement is a problem", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3340)], person, o);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3340)], claude, { ...o, at: Date.now() + 10 });
  assert.equal((await markOf(o, m)).status, "matched");

  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3000)], claude, { ...o, at: Date.now() + 20 });
  const mark = await markOf(o, m);
  assert.equal(mark.status, "problem");
  assert.match(mark.problems[0], /Natalie says 3,340 and Claude says 3,000 for 2026-01-01 to 2026-11-30/);
  assert.equal(mark.gaps[0].total, 3340, "the person's total is the one compared");
  assert.equal(mark.gaps[0].by, "person");
});

Deno.test("a person's older total still beats Claude's newer one when they agree within tolerance", async () => {
  const app = fresh();
  const m = metric(app, "spend", { unit: "usd", tolerance: 5 });
  const o = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3340)], person, { ...o, at: 1000 });
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3343)], claude, { ...o, at: 2000 });
  const mark = await markOf(o, m);
  assert.equal(mark.status, "matched");
  assert.equal(mark.gaps[0].by, "person");
});

Deno.test("tolerance allows a small gap and flags a bigger one", async () => {
  const app = fresh();
  const m = metric(app, "spend", { unit: "usd", tolerance: 5 });
  const o = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3345)], claude, o);
  assert.equal((await markOf(o, m)).status, "matched");
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3346)], claude, { ...o, at: Date.now() + 5 });
  const mark = await markOf(o, m);
  assert.equal(mark.status, "off");
  assert.equal(mark.name, "spend: off by $6");
});

Deno.test("month and year edges: leap February, December 31 and a one-day range", async () => {
  const app = fresh();
  const leap = metric(app, "leap", { days: daily("2028-01-01", "2028-12-31") });
  const o = { ...opts(leap), today: "2029-01-05" };
  await approve(o, leap.key);
  await recordTotals([total(leap, "2028-02-01", "2028-02-29", 290)], claude, o);
  const feb = (await loadChecks(owner, "2028-02-01", "2028-02-29", o)).mark(leap.key)!;
  assert.equal(feb.status, "matched");
  assert.equal(feb.through, "2028-02-29");
  await recordTotals([total(leap, "2028-12-01", "2028-12-31", 310)], claude, o);
  const dec = (await loadChecks(owner, "2028-12-01", "2028-12-31", o)).mark(leap.key)!;
  assert.equal(dec.status, "matched", "December 31 is finished on January 5");
  const day = (await loadChecks(owner, "2028-12-31", "2028-12-31", o)).mark(leap.key)!;
  assert.equal(day.status, "unchecked", "a one-day range cuts the month, so its total is outside");
  const none = { ...o, today: "2028-12-31" };
  assert.equal((await loadChecks(owner, "2028-12-01", "2028-12-31", none)).mark(leap.key)!.reason, "Month not finished");
});

Deno.test("a day with no rows is a problem and a day with 0 is not", async () => {
  const app = fresh();
  const days = daily("2026-01-01", "2026-01-31");
  const withGap = { ...days };
  for (const day of ["2026-01-10", "2026-01-11", "2026-01-12", "2026-01-20"]) delete withGap[day];
  const bad = metric(app, "gap", { days: withGap, rules: [noMissingDays((f, t) => Object.keys(withGap).filter((d) => d >= f && d <= t))] });
  const zeros = { ...withGap, "2026-01-10": 0, "2026-01-11": 0, "2026-01-12": 0, "2026-01-20": 0 };
  const zero = metric(app, "zero", { days: zeros, rules: [noMissingDays((f, t) => Object.keys(zeros).filter((d) => d >= f && d <= t))] });
  const o = opts(bad, zero);
  const checks = await loadChecks(owner, "2026-01-01", "2026-01-31", o);
  const missing = checks.mark(bad.key)!;
  assert.equal(missing.status, "problem");
  assert.equal(missing.problems[0], "No rows for 3 days: 2026-01-10 to 2026-01-12. A day with none must be sent as 0.");
  assert.equal(checks.mark(zero.key)!.problems.length, 0);
  assert.notEqual(checks.mark(zero.key)!.status, "problem");
});

Deno.test("double counting, parts that do not add up, sameAs and sameDates", async () => {
  const app = fresh();
  const total_ = metric(app, "all", { days: daily("2026-01-01", "2026-01-31", 10) });
  const a = metric(app, "a", { days: daily("2026-01-01", "2026-01-31", 4) });
  const b = metric(app, "b", { days: daily("2026-01-01", "2026-01-31", 5) });
  const sum = metric(app, "sum", { days: daily("2026-01-01", "2026-01-31", 10), rules: [partsAddUp([a.key, b.key], `${app}.sum`)] });
  const same = metric(app, "same", { days: daily("2026-01-01", "2026-01-31", 9), rules: [sameAs(sum.key)] });
  const double = metric(app, "double", { rules: [noDoubleCount(() => ["all", "meta", "google"], "clicks")] });
  const fine = metric(app, "fine", { rules: [noDoubleCount(() => ["meta", "google"], "clicks"), sameDates({ label: "x", lastDay: () => "2026-01-31" }, { label: "y", lastDay: () => "2026-01-31" })] });
  const ratio = metric(app, "ratio", { rules: [sameDates({ label: "spend", lastDay: () => "2026-11-30" }, { label: "clicks", lastDay: () => "2026-12-16" })] });
  const o = opts(total_, a, b, sum, same, double, fine, ratio);
  const checks = await loadChecks(owner, "2026-01-01", "2026-01-31", o);
  assert.match(checks.mark(sum.key)!.problems[0], /\.a \+ .*\.b adds up to 279, but .*sum is 310/);
  assert.match(checks.mark(same.key)!.problems[0], /is 279, but .*sum is 310/);
  assert.match(checks.mark(double.key)!.problems[0], /"all" and for meta, google/);
  assert.equal(checks.mark(fine.key)!.problems.length, 0);
  assert.equal(checks.mark(ratio.key)!.problems[0], "These stop on different days: spend on 2026-11-30, clicks on 2026-12-16.");
});

Deno.test("a calculated number inherits the worst status of what it uses", async () => {
  const app = fresh();
  const clicks = metric(app, "clicks");
  const spend = metric(app, "spend", { unit: "usd" });
  const cpc = metric(app, "cpc", { unit: "usd", uses: [`${app}.clicks`, `${app}.spend`] });
  const o = opts(clicks, spend, cpc);
  await approve(o, clicks.key, spend.key, cpc.key);
  await recordTotals([total(cpc, "2026-01-01", "2026-11-30", 3340), total(clicks, "2026-01-01", "2026-11-30", 3340)], claude, o);
  let mark = await markOf(o, cpc);
  assert.equal(mark.status, "unchecked", "spend has no total yet");
  assert.equal(mark.reason, "spend is not checked yet");
  await recordTotals([total(spend, "2026-01-01", "2026-11-30", 99)], claude, o);
  mark = await markOf(o, cpc);
  assert.equal(mark.status, "off");
  assert.deepEqual(mark.inherited, ["spend is off."]);
  await recordTotals([total(spend, "2026-01-01", "2026-11-30", 3340)], claude, { ...o, at: Date.now() + 30 });
  assert.equal((await markOf(o, cpc)).status, "matched");
});

Deno.test("a changed definition needs a new approval, and without one nothing is matched", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3340)], claude, o);
  let mark = await markOf(o, m);
  assert.equal(mark.status, "unchecked");
  assert.equal(mark.reason, "Definition needs approval");
  await approve(o, m.key);
  assert.equal((await markOf(o, m)).status, "matched");
  const changed = opts({ ...m, definition: "SQLs, now counting renewals too" });
  mark = await markOf(changed, m);
  assert.equal(mark.reason, "Definition needs approval");
  assert.equal(mark.approved, false);
  const off = metric(app, "off", { days: daily("2026-01-01", "2026-12-16", 11) });
  const oo = opts(off);
  await recordTotals([total(off, "2026-01-01", "2026-11-30", 3340)], claude, oo);
  assert.equal((await markOf(oo, off)).status, "off", "an unapproved number can still be off");
});

Deno.test("a typed-in number is unchecked with its own label", async () => {
  const app = fresh();
  const m = metric(app, "spend", { typedIn: () => true });
  const o = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3340)], claude, o);
  const mark = await markOf(o, m);
  assert.equal(mark.status, "unchecked");
  assert.equal(mark.reason, "Typed in");
  assert.equal(mark.name, "spend: typed in");
});

Deno.test("a number with no value is unchecked", async () => {
  const app = fresh();
  const m = metric(app, "later", { days: {} });
  assert.equal((await markOf(opts(m), m)).reason, "No number for these dates");
});

Deno.test("a throwing value or rule marks only that number as a problem", async () => {
  const app = fresh();
  const boom = metric(app, "boom", { value: () => { throw new Error("table is gone"); } });
  const rule = metric(app, "rule", { rules: [() => { throw new Error("bad rule"); }] });
  const fine = metric(app, "fine");
  const o = opts(boom, rule, fine);
  const checks = await loadChecks(owner, "2026-01-01", "2026-12-16", o);
  assert.equal(checks.mark(boom.key)!.status, "problem");
  assert.equal(checks.mark(boom.key)!.problems[0], "Reading this number failed: table is gone");
  assert.equal(checks.mark(rule.key)!.status, "problem");
  assert.match(checks.mark(rule.key)!.problems[0], /bad rule/);
  assert.equal(checks.mark(fine.key)!.status, "unchecked");
});

