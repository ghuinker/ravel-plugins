import assert from "node:assert/strict";
import { approve, claude, daily, fresh, markOf, metric, opts, owner, person, total } from "./testkit.ts";
import { approveDefinition, loadChecks, noDoubleCount, noMissingDays, pushReply, recordTotals, removeTotal, type Options } from "./api.ts";

Deno.test("a calculated number with uses and no totals of its own matches when what it uses matches", async () => {
  const app = fresh();
  const clicks = metric(app, "clicks");
  const spend = metric(app, "spend");
  const cpc = metric(app, "cpc", { uses: [`${app}.clicks`, `${app}.spend`] });
  const o = opts(clicks, spend, cpc);
  await approve(o, clicks.key, spend.key);
  await recordTotals([total(clicks, "2026-01-01", "2026-11-30", 3340), total(spend, "2026-01-01", "2026-09-30", 2730)], claude, o);
  let mark = await markOf(o, cpc);
  assert.equal(mark.status, "unchecked");
  assert.equal(mark.reason, "spend is not checked yet");
  await recordTotals([total(spend, "2026-10-01", "2026-11-30", 610)], claude, o);
  mark = await markOf(o, cpc);
  assert.equal(mark.status, "unchecked");
  assert.equal(mark.reason, "Definition needs approval");
  await approve(o, cpc.key);
  mark = await markOf(o, cpc);
  assert.equal(mark.status, "matched");
  assert.equal(mark.through, "2026-11-30");
});

Deno.test("a calculated number's through date comes from the numbers it uses", async () => {
  const app = fresh();
  const a = metric(app, "a");
  const b = metric(app, "b");
  const calc = metric(app, "calc", { uses: [a.key, b.key] });
  const o = opts(a, b, calc);
  await approve(o, a.key, b.key, calc.key);
  await recordTotals([total(a, "2026-01-01", "2026-11-30", 3340), total(b, "2026-01-01", "2026-11-30", 3340)], claude, o);
  const mark = await markOf(o, calc);
  assert.equal(mark.status, "matched");
  assert.equal(mark.through, "2026-11-30");
  assert.deepEqual(mark.uses.map((use) => use.through), ["2026-11-30", "2026-11-30"]);
});

Deno.test("rules see the range cut at yesterday, and are skipped when it is all future or only today", async () => {
  const app = fresh();
  const seen: string[] = [];
  const spy = Object.assign((from: string, to: string) => { seen.push(`${from} ${to}`); return undefined; }, { label: "spy" });
  const m = metric(app, "sqls", { days: daily("2026-01-01", "2026-12-31"), rules: [spy] });
  const o = opts(m);
  const checks = await loadChecks(owner, "2026-01-01", "2026-12-31", o);
  checks.mark(m.key);
  assert.deepEqual(seen, ["2026-01-01 2026-12-16"]);
  assert.equal(checks.mark(m.key)!.value, 365 * 10, "value() keeps the range the page passed");
  seen.length = 0;
  await markOf(o, m, "2026-12-17", "2026-12-31");
  await markOf(o, m, "2026-12-20", "2026-12-31");
  assert.deepEqual(seen, []);
  await markOf(o, m, "2026-12-10", "2026-12-17");
  assert.deepEqual(seen, ["2026-12-10 2026-12-16"]);
});

Deno.test("noMissingDays ignores up to lag missing days at the end and always counts the rest", async () => {
  const app = fresh();
  const make = (name: string, missing: string[], lag?: number, minRun?: number) => {
    const days = daily("2026-12-01", "2026-12-16");
    for (const day of missing) delete days[day];
    return metric(app, name, { days, rules: [noMissingDays((f, t) => Object.keys(days).filter((d) => d >= f && d <= t), lag, minRun)] });
  };
  const two = make("two", ["2026-12-15", "2026-12-16"]);
  const three = make("three", ["2026-12-14", "2026-12-15", "2026-12-16"]);
  const middle = make("middle", ["2026-12-05", "2026-12-06", "2026-12-07"]);
  const quiet = make("quiet", ["2026-12-05", "2026-12-06", "2026-12-12"]);
  const strict = make("strict", ["2026-12-12"], 2, 1);
  const lastOne = make("last", ["2026-12-16"], 0, 1);
  const both = make("both", ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-16"]);
  const o = opts(two, three, middle, lastOne, both, quiet, strict);
  const dec = await loadChecks(owner, "2026-12-01", "2026-12-31", o);
  assert.match(dec.mark(three.key)!.problems[0], /^No rows for 3 days: 2026-12-14 to 2026-12-16\./);
  assert.match(dec.mark(middle.key)!.problems[0], /^No rows for 3 days: 2026-12-05 to 2026-12-07\./);
  assert.equal(dec.mark(quiet.key)!.problems.length, 0, "a gap of one or two days is a quiet weekend");
  assert.match(dec.mark(strict.key)!.problems[0], /^No rows for 1 day: 2026-12-12\./);
  assert.equal(dec.mark(two.key)!.problems.length, 0);
  assert.match(dec.mark(lastOne.key)!.problems[0], /2026-12-16/);
  assert.match(dec.mark(both.key)!.problems[0], /^No rows for 3 days: 2026-12-05 to 2026-12-07\./);
});

Deno.test("noMissingDays flags every missing day of a range that ended before yesterday", async () => {
  const app = fresh();
  const days = daily("2026-12-01", "2026-12-09");
  const m = metric(app, "past", { days, rules: [noMissingDays((f, t) => Object.keys(days).filter((d) => d >= f && d <= t))] });
  const o = opts(m);
  const closed = await markOf(o, m, "2026-12-01", "2026-12-12");
  assert.match(closed.problems[0], /^No rows for 3 days: 2026-12-10 to 2026-12-12\./);
  assert.equal((await markOf(o, m, "2026-12-01", "2026-12-11")).problems.length, 0, "two days are a quiet weekend");
  const open = await markOf(o, m, "2026-12-01", "2026-12-31");
  assert.match(open.problems[0], /^No rows for 7 days: 2026-12-10 to 2026-12-16\./);
});

Deno.test("default tolerance is 0 for counts and 1 for dollars", async () => {
  const app = fresh();
  const count = metric(app, "count");
  const usd = metric(app, "usd", { unit: "usd" });
  const o = opts(count, usd);
  await approve(o, count.key, usd.key);
  await recordTotals([total(count, "2026-01-01", "2026-11-30", 3341), total(usd, "2026-01-01", "2026-11-30", 3341)], claude, o);
  assert.equal((await markOf(o, count)).status, "off");
  assert.equal((await markOf(o, usd)).status, "matched");
  assert.equal((await markOf(o, usd)).tolerance, 1);
  await recordTotals([total(usd, "2026-01-01", "2026-11-30", 3342)], claude, { ...o, at: Date.now() + 9 });
  assert.equal((await markOf(o, usd)).status, "off");
});

Deno.test("pushReply gives each kind of problem only its own advice", async () => {
  const app = fresh();
  const days = daily("2026-01-01", "2026-12-16");
  const gone = { ...days };
  for (const day of ["2026-03-04", "2026-03-05", "2026-03-06"]) delete gone[day];
  const missing = metric(app, "missing", { days: gone, rules: [noMissingDays((f, t) => Object.keys(gone).filter((d) => d >= f && d <= t))] });
  const double = metric(app, "double", { rules: [noDoubleCount(() => ["all", "meta"], "clicks")] });
  const broke = metric(app, "broke", { rules: [() => { throw new Error("boom"); }] });
  const dis = metric(app, "dis");
  const calc = metric(app, "calc", { uses: [dis.key] });
  const o = opts(missing, double, broke, dis, calc);
  await approve(o, dis.key, calc.key);
  await recordTotals([total(dis, "2026-01-01", "2026-11-30", 3340)], person, o);
  await recordTotals([total(dis, "2026-01-01", "2026-11-30", 3000)], claude, { ...o, at: Date.now() + 5 });
  const reply = await pushReply(app, "2026-01-01", "2026-12-16", o);
  const line = (key: string) => reply.split("\n").find((l) => l.startsWith(`- ${key} `))!;
  assert.match(line("missing"), /No rows for 3 days: 2026-03-04 to 2026-03-06\. A day with none must be sent as 0\. Pull the daily rows again from the report for those days and send them, with 0 for any day that had none\.$/);
  assert.match(line("double"), /counts the same clicks twice\. Send either the "all" rows or the split rows, not both\.$/);
  assert.doesNotMatch(line("double"), /Pull/);
  assert.match(line("broke"), /boom\. Tell the owner about this error and change no numbers\.$/);
  assert.doesNotMatch(line("broke"), /Pull|with 0 for any day/);
  assert.match(line("dis"), /Natalie says 3,340 and Claude says 3,000 for 2026-01-01 to 2026-11-30\. Do not send either one again\./);
  assert.doesNotMatch(line("dis"), /with 0 for any day/);
  assert.equal(line("calc"), `- calc (${app}.calc): It is calculated from dis (${app}.dis). dis has a problem. Fix that number first.`);
  assert.doesNotMatch(reply, /calc \(\w+\.calc\) is missing/, "a calculated number needs no total of its own");
});

Deno.test("approving needs the definition the person saw", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o = opts(m);
  await assert.rejects(approveDefinition(m.key, "Natalie", "an old definition", o), /changed since you read it/);
  assert.equal((await markOf(o, m)).approved, false);
  await approveDefinition(m.key, "Natalie", m.definition, o);
  assert.equal((await markOf(o, m)).approved, true);
});

Deno.test("removeTotal takes back a person's own total and leaves Claude's", async () => {
  const app = fresh();
  const m = metric(app, "sqls");
  const o: Options = opts(m);
  await approve(o, m.key);
  await recordTotals([total(m, "2026-01-01", "2026-11-30", 3340)], claude, o);
  await recordTotals([total(m, "2026-01-01", "2026-11-31".replace("31", "30"), 1)], person, { ...o, at: Date.now() + 3 });
  assert.equal((await markOf(o, m)).status, "problem");
  assert.equal(removeTotal(m.key, "2026-01-01", "2026-11-30"), 1);
  const mark = await markOf(o, m);
  assert.equal(mark.status, "matched");
  assert.equal(mark.gaps[0].by, "claude");
  assert.equal(removeTotal(m.key, "2026-01-01", "2026-11-30"), 0);
});
