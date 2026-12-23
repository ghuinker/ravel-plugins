import assert from "node:assert/strict";
import { fmt, fmtShort } from "./format.ts";
import { perLoad } from "./load.ts";
import { noDoubleCount, noMissingDays, noRepeats, partsAddUp, sameAs, sameChannels } from "./rules.ts";
import { daily, fresh, markOf, metric, opts, owner, person, series, total } from "./testkit.ts";
import { loadChecks } from "./page.ts";
import { evaluate } from "./evaluate.ts";
import { monthEnd } from "./dates.ts";
import { recordTotals } from "./totals.ts";
import type { Rule } from "./types.ts";

const run = (rule: Rule) =>
  rule("2026-01-01", "2026-01-31", { key: "k", unit: "count", yesterday: "2026-12-16", value: () => undefined, unitOf: () => "count", label: (key) => key, app: () => "a" }) as string | undefined;

Deno.test("noRepeats names up to three identifiers", () => {
  assert.equal(run(noRepeats(() => [], "order")), undefined);
  assert.equal(run(noRepeats(() => ["A-1"], "order")), "1 order is in there more than once: A-1.");
  assert.equal(run(noRepeats(() => [1, 2, 3, 4, 5], "order")), "5 orders are in there more than once: 1, 2, 3 and 2 more.");
});

Deno.test("a broken noRepeats makes the number a problem", async () => {
  const app = fresh();
  const m = metric(app, "orders", { rules: [noRepeats(() => ["1001"], "order")] });
  const mark = await markOf(opts(m), m);
  assert.equal(mark.status, "problem");
  assert.deepEqual(mark.problemKinds, ["rule:No repeats"]);
});

Deno.test("channel names that differ only in case, spaces, dashes or underscores count as one channel twice", () => {
  const rule = (channels: string[]) => run(noDoubleCount(() => channels, "SQLs"));
  assert.match(rule(["google ads", "google_ads", "meta"])!, /"google ads" and "google_ads", which look like the same channel/);
  assert.match(rule(["Meta", "meta"])!, /same channel/);
  assert.match(rule(["google-ads", "googleads"])!, /same channel/);
  assert.equal(rule(["google_ads", "meta", "direct"]), undefined);
  assert.match(rule(["all", "meta"])!, /"all" and for meta/);
});

Deno.test("money is cents shown as dollars, and large gaps are short", () => {
  assert.equal(fmt(1234567, "money"), "$12,345.67");
  assert.equal(fmt(-500, "money"), "-$5");
  assert.equal(fmt(12.5, "percent"), "12.5%");
  assert.equal(fmtShort(1957988, "count"), "2.0M");
  assert.equal(fmtShort(-176000, "count"), "-176K");
  assert.equal(fmtShort(14628000, "money"), "$146K");
  assert.equal(fmtShort(250000000, "money"), "$2.5M");
  assert.equal(fmtShort(9999, "count"), "9,999");
});

Deno.test("perLoad reads once while one load is worked out and again on the next", async () => {
  const app = fresh();
  let reads = 0;
  const read = perLoad((a: string, b: string) => { reads++; return a + b; });
  const m = metric(app, "x", { value: (f, t) => { read(f, t); read(f, t); return read(f, t).length; } });
  const o = opts(m);
  (await loadChecks(owner, "2026-01-01", "2026-12-16", o)).mark(m.key);
  assert.equal(reads, 1);
  assert.equal(read("2026-01-01", "2026-12-16").length, 20, "outside a load it always reads");
  assert.equal(reads, 2);
  (await loadChecks(owner, "2026-01-01", "2026-12-16", o)).mark(m.key);
  assert.equal(reads, 3);
});

const side = (label: string, ...channels: string[]) => ({ label, channels: () => channels });

Deno.test("sameChannels names the channels with results and no input, and passes input with no results yet", () => {
  const both = (a: string[], b: string[]) => run(sameChannels(side("Conversions", ...a), side("Clicks", ...b)));
  assert.equal(both(["meta", "google_ads"], ["Google Ads", "meta"]), undefined);
  assert.equal(both([], []), undefined);
  assert.equal(both(["meta", "direct", "email"], ["meta"]), "Conversions include direct and email, which have no clicks.");
  assert.equal(both(["meta", "direct"], ["meta", "tiktok"]), "Conversions include direct, which has no clicks.");
  assert.equal(both(["meta"], ["meta", "tiktok"]), undefined);
  assert.equal(both(["a", "b", "c", "d", "e", "f"], []), "Conversions include a, b, c, d and 2 more, which have no clicks.");
});

Deno.test("sameChannels says nothing when a side only has a total for all channels", () => {
  const both = (a: string[], b: string[]) => run(sameChannels(side("Conversions", ...a), side("Clicks", ...b)));
  assert.equal(both(["all"], ["meta", "google"]), undefined);
  assert.equal(both(["meta"], ["All"]), undefined);
  assert.equal(both(["all", "meta"], ["meta"]), "Conversions include all, which has no clicks.");
});

Deno.test("a rate over different channels is a calculation problem for Claude", async () => {
  const app = fresh();
  const m = metric(app, "rate", { unit: "percent", value: () => 2.2, rules: [sameChannels(side("Conversions", "direct", "meta"), side("Clicks", "meta"))] });
  const [found] = await evaluate("2026-01-01", "2026-01-31", opts(m));
  assert.deepEqual(found.mark.problemKinds, ["rule:Same channels"]);
  assert.match(found.forClaude[0], /include direct, which has no clicks\. Count both sides over the same channels\.$/);
  assert.deepEqual(found.forOwner, []);
});

Deno.test("partsAddUp and sameAs compare cents and dollars as the same amount", async () => {
  const app = fresh();
  const number = (name: string, unit: "money" | "dollars", value: number, rules: Rule[] = []) => metric(app, name, { unit, value: () => value, rules });
  const parts = [number("cents", "money", 1010), number("dollars", "dollars", 20.2)];
  const keys = parts.map((m) => m.key);
  for (const [unit, whole] of [["dollars", 30.3], ["money", 3030]] as const) {
    const sum = number(`sum-${unit}`, unit, whole, [partsAddUp(keys, `${app}.sum-${unit}`), sameAs(`${app}.other-${unit}`)]);
    const other = number(`other-${unit}`, unit === "money" ? "dollars" : "money", unit === "money" ? 30.3 : 3030);
    assert.deepEqual((await markOf(opts(...parts, sum, other), sum)).problems, []);
  }
  const short = number("short", "dollars", 40, [partsAddUp(keys, `${app}.short`), sameAs(keys[0])]);
  assert.deepEqual((await markOf(opts(...parts, short), short)).problems, [
    "cents + dollars adds up to $30.30, but short is $40.",
    "short is $40, but cents is $10.10 for the same dates.",
  ]);
});

Deno.test("a number in dollars takes typed totals in dollars and matches within one dollar", async () => {
  const app = fresh();
  const m = metric(app, "revenue", { unit: "dollars", value: () => 72200.4 });
  const o = opts(m);
  await recordTotals([total(m, "2026-11-01", "2026-11-30", 72201.234)], person, o);
  const near = await markOf(o, m, "2026-11-01", "2026-11-30");
  assert.equal(near.gaps[0].total, 72201.23);
  assert.equal(near.gaps[0].ok, true);
  await recordTotals([total(m, "2026-11-01", "2026-11-30", 72202)], person, { ...o, at: Date.now() + 1 });
  const off = await markOf(o, m, "2026-11-01", "2026-11-30");
  assert.equal(off.status, "off");
  assert.equal(off.name, "revenue: off by $1.60");
  assert.equal(fmt(1234.5, "dollars"), "$1,234.50");
  assert.equal(fmtShort(146280, "dollars"), "$146K");
});

Deno.test("a 31st in a 30 day month is refused by name, and monthEnd gives the real end", async () => {
  const app = fresh();
  const m = metric(app, "orders", { days: daily("2026-11-01", "2026-11-30"), rules: [noMissingDays((f, t) => Object.keys(daily("2026-11-01", "2026-11-30")).filter((day) => day >= f && day <= t))] });
  const o = opts(m);
  const bad = /Bad dates for checks: 2026-11-01 to 2026-11-31/;
  await assert.rejects(() => loadChecks(owner, "2026-11-01", "2026-11-31", o), bad);
  await assert.rejects(() => evaluate("2026-11-01", "2026-11-31", o), bad);
  await assert.rejects(() => recordTotals([total(m, "2026-11-01", "2026-11-31", 1)], person, o), /not "2026-11-31"/);
  assert.deepEqual((await markOf(o, m, "2026-11-01", monthEnd("2026-11-15"))).problems, []);
});

Deno.test("a snapshot shows nothing outside its own dates", async () => {
  const app = fresh();
  const read = series({ "2026-11-30": 500 });
  const m = metric(app, "pipeline", { value: (f, t) => f === "2026-11-01" && t === "2026-11-30" ? read(f, t) : undefined, rules: [noRepeats(() => ["A-1"], "order")] });
  const o = opts(m);
  assert.notEqual((await loadChecks(owner, "2026-11-01", "2026-11-30", o)).badge(m.key), "");
  for (const [from, to] of [["2026-10-01", "2026-10-31"], ["2026-01-01", "2026-12-16"]]) {
    const checks = await loadChecks(owner, from, to, o);
    assert.equal(checks.badge(m.key), "");
    assert.deepEqual(checks.mark(m.key)!.problems, []);
    const [found] = await evaluate(from, to, o);
    assert.deepEqual([found.forClaude, found.forOwner], [[], []]);
  }
});
