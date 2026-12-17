import assert from "node:assert/strict";
import { loadChecks, noDoubleCount, noMissingDays, perLoad, pushReply, recordTotals, shortLabel } from "./api.ts";
import { fmtShort } from "./format.ts";
import { approve, claude, daily, fresh, metric, opts, owner, total } from "./testkit.ts";

const text = (value: unknown): string => typeof value === "string" ? value : (value as { value: string }).value;
const from = "2026-01-01";
const to = "2026-12-16";

Deno.test("a gap that fails an outside total leads over a rule problem, a code error does not", async () => {
  const app = fresh();
  const days = daily(from, to);
  for (const day of ["2026-03-04", "2026-03-05", "2026-03-06"]) delete days[day];
  const rule = noMissingDays((f, t) => Object.keys(days).filter((d) => d >= f && d <= t));
  const both = metric(app, "both", { days, rules: [rule] });
  const broke = metric(app, "broke", { days, rules: [rule, () => { throw new Error("boom"); }] });
  const o = opts(both, broke);
  await approve(o, both.key, broke.key);
  await recordTotals([total(both, from, "2026-11-30", 3340), total(broke, from, "2026-11-30", 3340)], claude, o);
  const checks = await loadChecks(owner, from, to, o);
  const lead = checks.mark(both.key)!;
  assert.equal(lead.status, "problem");
  assert.equal(shortLabel(lead), "Off by 30");
  assert.equal(lead.name, "both: off by 30");
  assert.equal(lead.problems.length, 1, "the rule problem is still there for the panel");
  const badge = text(checks.badge(both.key));
  assert.match(badge, /data-tip="Off by 30"/);
  assert.doesNotMatch(badge, />Off by 30</, "the words are a tooltip, not text beside the icon");
  const error = checks.mark(broke.key)!;
  assert.equal(shortLabel(error), "Needs a look");
  assert.match(error.name, /^broke: problem, /);
});

Deno.test("a calculated number whose only trouble is inherited is quiet and not counted", async () => {
  const app = fresh();
  const sqls = metric(app, "sqls");
  const rate = metric(app, "rate", { uses: [sqls.key] });
  const o = opts(sqls, rate);
  await approve(o, sqls.key, rate.key);
  await recordTotals([total(sqls, from, "2026-11-30", 3000)], claude, o);
  const checks = await loadChecks(owner, from, to, o);
  const mark = checks.mark(rate.key)!;
  assert.equal(mark.status, "off");
  assert.equal(mark.inheritedOnly, true);
  assert.equal(shortLabel(mark), "Uses sqls");
  assert.match(mark.name, /^rate: uses sqls\. sqls is off\./);
  assert.equal(checks.mark(sqls.key)!.inheritedOnly, false);
  assert.equal(checks.summary([sqls.key, rate.key]), "1 number to check");
  assert.equal(checks.summary([rate.key]), undefined);
  assert.equal(text(checks.notice([rate.key])), "");
  assert.match(text(checks.notice([sqls.key, rate.key])), /1 number to check/);
  assert.match(text(checks.badge(rate.key)), /data-tip="Uses sqls"/);
  assert.match(text(checks.badge(rate.key)), /aria-label="rate: uses sqls\./);
});

Deno.test("channel names that differ only in case, spaces, dashes or underscores count as one channel twice", () => {
  const rule = (channels: string[]) => noDoubleCount(() => channels, "SQLs")("2026-01-01", "2026-01-31", () => undefined, "k", "2026-12-16");
  assert.match(rule(["google ads", "google_ads", "meta"])!, /"google ads" and "google_ads", which look like the same channel/);
  assert.match(rule(["Meta", "meta"])!, /same channel/);
  assert.match(rule(["google-ads", "googleads"])!, /same channel/);
  assert.equal(rule(["google_ads", "meta", "direct"]), undefined);
  assert.match(rule(["all", "meta"])!, /"all" and for meta/);
});

Deno.test("the push reply for a channel sent twice asks for one spelling", async () => {
  const app = fresh();
  const m = metric(app, "twice", { rules: [noDoubleCount(() => ["Direct", "direct"], "SQLs")] });
  const reply = await pushReply(app, from, to, opts(m));
  assert.match(reply, /Send each channel once, under one spelling\./);
  assert.doesNotMatch(reply, /"all" rows/);
});

Deno.test("a lead gap with no number on the site says so", async () => {
  const app = fresh();
  const days = daily("2026-08-01", "2026-12-16");
  const m = metric(app, "moved", { days });
  const o = opts(m);
  await recordTotals([total(m, "2026-07-01", "2026-07-31", 310)], claude, o);
  const mark = (await loadChecks(owner, "2026-07-01", to, o)).mark(m.key)!;
  assert.equal(mark.status, "off");
  assert.equal(shortLabel(mark), "Site has none");
});

Deno.test("large gaps are short on the mark and exact in the sentence", () => {
  assert.equal(fmtShort(1957988, "count"), "2.0M");
  assert.equal(fmtShort(-176000, "count"), "-176K");
  assert.equal(fmtShort(32416, "count"), "32.4K");
  assert.equal(fmtShort(9999, "count"), "9,999");
  assert.equal(fmtShort(146280, "usd"), "$146K");
  assert.equal(fmtShort(2500000, "usd"), "$2.5M");
});

Deno.test("perLoad reads once while one load is worked out and again on the next", async () => {
  const app = fresh();
  let reads = 0;
  const read = perLoad((a: string, b: string) => { reads++; return a + b; });
  const m = metric(app, "x", { value: (f, t) => { read(f, t); read(f, t); return read(f, t).length; } });
  const o = opts(m);
  const first = await loadChecks(owner, from, to, o);
  first.mark(m.key);
  assert.equal(reads, 1);
  assert.equal(read(from, to).length, 20, "outside a load it always reads");
  assert.equal(reads, 2);
  (await loadChecks(owner, from, to, o)).mark(m.key);
  assert.equal(reads, 3);
});
