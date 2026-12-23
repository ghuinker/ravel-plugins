import assert from "node:assert/strict";
import { loadChecks } from "./page.ts";
import { evaluate } from "./evaluate.ts";
import { noMissingDays, sameAs, sameChannels, sameDates } from "./rules.ts";
import { ctxFor, daily, fresh, metric, opts } from "./testkit.ts";
import type { Metric } from "./types.ts";
import { fixSentence } from "./words.ts";
import { watch, type WatchIO } from "./watch.ts";

const MONDAY = "2026-12-21";
const on = (today: string, ...metrics: Metric[]) => ({ ...opts(...metrics), today });
const rowsOf = (days: Record<string, number>) => (from: string, to: string) => Object.keys(days).filter((day) => day >= from && day <= to);
const YEAR = ["2026-01-01", "2026-12-31"] as const;

/** A number with a row for every day up to `last`. */
function upTo(app: string, name: string, last: string, extra: Partial<Metric> = {}): Metric {
  const days = daily("2026-01-01", last);
  return metric(app, name, { days, rules: [noMissingDays(rowsOf(days))], ...extra });
}

async function found(metrics: Metric[], key: string, today = MONDAY, from: string = YEAR[0], to: string = YEAR[1]) {
  const entry = (await evaluate(from, to, on(today, ...metrics))).find((e) => e.mark.key === key)!;
  return { mark: entry.mark, claude: entry.forClaude, owner: entry.forOwner };
}

const badge = async (metrics: Metric[], key: string, today = MONDAY) => {
  const html = (await loadChecks(ctxFor("agent"), YEAR[0], YEAR[1], on(today, ...metrics))).badge(key);
  return html === "" ? "" : html.value;
};

Deno.test("data through Friday is fine on Monday, and days after today are never missing", async () => {
  const m = upTo(fresh(), "leads", "2026-12-18");
  const got = await found([m], m.key);
  assert.deepEqual([got.mark.problems, got.claude, got.owner], [[], [], []]);
  assert.equal(await badge([m], m.key), "");
});

Deno.test("four days without data are silent, and a fifth goes to the owner as late data", async () => {
  const app = fresh();
  const four = upTo(app, "four", "2026-12-16");
  const five = upTo(app, "five", "2026-12-15");
  assert.deepEqual((await found([four, five], four.key)).mark.problems, []);
  const late = await found([four, five], five.key);
  assert.deepEqual(late.mark.problemKinds, ["late"]);
  assert.deepEqual(late.owner, ["five: Nothing has come in since December 15."]);
  assert.deepEqual(late.claude, []);
  assert.equal(fixSentence(late.mark), undefined);
  const html = await badge([four, five], five.key);
  assert.match(html, /data-checks-mark="problem"/);
  assert.doesNotMatch(html, /data-checks-fix/);
});

Deno.test("a hole with data on both sides stays Claude's, beside late data for the owner", async () => {
  const days = daily("2026-01-01", "2026-12-10");
  for (const day of ["2026-03-04", "2026-03-05", "2026-03-06"]) delete days[day];
  const m = metric(fresh(), "leads", { days, rules: [noMissingDays(rowsOf(days))] });
  const got = await found([m], m.key);
  assert.deepEqual(got.mark.problemKinds, ["rule:No missing days", "late"]);
  assert.match(got.claude[0], /^No data for 3 days: Mar 4, 2026 to Mar 6, 2026\./);
  assert.equal(got.claude.length, 1);
  assert.deepEqual(got.owner, ["leads: Nothing has come in since December 10."]);
});

Deno.test("a running month with no rows says since when", async () => {
  const days = daily("2026-01-01", "2026-11-25");
  const m = metric(fresh(), "leads", { value: () => 4, rules: [noMissingDays(rowsOf(days))] });
  const got = await found([m], m.key, MONDAY, "2026-12-01", "2026-12-31");
  assert.deepEqual(got.owner, ["leads: Nothing has come in since November 25."]);
  assert.deepEqual(got.claude, []);
});

const stops = (label: string, ...days: string[]) => ({ label, lastDay: (from: string, to: string) => days.filter((day) => day >= from && day <= to).sort().pop() });

Deno.test("sides of a ratio may stop three days apart, such as a Saturday with no results", async () => {
  const app = fresh();
  const near = metric(app, "near", { rules: [sameDates(stops("Spend", "2026-12-19"), stops("Results", "2026-12-18"))] });
  const three = metric(app, "three", { rules: [sameDates(stops("Spend", "2026-12-20"), stops("Results", "2026-12-17"))] });
  const tight = metric(app, "tight", { rules: [sameDates(stops("Spend", "2026-12-19"), stops("Results", "2026-12-18"), { within: 0 })] });
  const metrics = [near, three, tight];
  assert.deepEqual((await found(metrics, near.key)).mark.problems, []);
  assert.deepEqual((await found(metrics, three.key)).mark.problems, []);
  assert.deepEqual((await found(metrics, tight.key)).mark.problemKinds, ["late"]);
});

Deno.test("a side that stops early is late data in a running range and a mistake in a finished one", async () => {
  const m = metric(fresh(), "cost", { rules: [sameDates(stops("Spend", "2026-11-30", "2026-12-20"), stops("Results", "2026-11-20", "2026-12-02"))] });
  const finished = await found([m], m.key, MONDAY, "2026-11-01", "2026-11-30");
  assert.deepEqual(finished.mark.problemKinds, ["rule:Same last day"]);
  assert.equal(finished.claude.length, 1);
  assert.deepEqual(finished.owner, []);
  const running = await found([m], m.key);
  assert.deepEqual(running.mark.problemKinds, ["late"]);
  assert.deepEqual(running.owner, ["cost: Nothing has come in for Results since December 2."]);
  assert.deepEqual(running.claude, []);
});

Deno.test("revenue dated once a month beside daily leads stays silent", async () => {
  const app = fresh();
  const revenue = metric(app, "revenue", { unit: "dollars", days: { "2026-10-01": 900, "2026-11-01": 1100, "2026-12-01": 400 } });
  const leads = upTo(app, "leads", "2026-12-18");
  const each = metric(app, "each", { unit: "dollars", value: () => 12, uses: [revenue.key, leads.key] });
  for (const m of [revenue, leads, each]) assert.equal(await badge([revenue, leads, each], m.key), "");
});

const NOVEMBER = ["2026-11-01", "2026-11-30"] as const;
const DECEMBER = ["2026-12-01", "2026-12-31"] as const;

Deno.test("a source that stopped stays late data for the owner once the month is over", async () => {
  const app = fresh();
  const spend = upTo(app, "spend", "2026-11-24");
  const cost = metric(app, "cost", { rules: [sameDates(stops("Spend", "2026-11-30"), stops("Results", "2026-11-24"))] });
  for (const [key, text] of [[spend.key, "spend: Nothing has come in since November 24."], [cost.key, "cost: Nothing has come in for Results since November 24."]]) {
    const got = await found([spend, cost], key, MONDAY, ...NOVEMBER);
    assert.deepEqual([got.mark.problemKinds, got.owner, got.claude], [["late"], [text], []]);
    assert.equal(fixSentence(got.mark), undefined);
  }
});

Deno.test("in the first days of a new month, a quiet end of the last one is silent until it passes four days", async () => {
  const m = upTo(fresh(), "leads", "2026-11-27", { value: () => 4 });
  for (const range of [NOVEMBER, DECEMBER]) assert.deepEqual((await found([m], m.key, "2026-12-02", ...range)).mark.problems, []);
  for (const range of [NOVEMBER, DECEMBER]) {
    const got = await found([m], m.key, "2026-12-03", ...range);
    assert.deepEqual([got.mark.problemKinds, got.claude], [["late"], []]);
  }
});

Deno.test("a quiet end of a finished month with data after it stays Claude's", async () => {
  const days = daily("2026-01-01", "2026-12-20");
  for (const day of ["2026-11-28", "2026-11-29", "2026-11-30"]) delete days[day];
  const app = fresh();
  const leads = metric(app, "leads", { days, rules: [noMissingDays(rowsOf(days))] });
  const cost = metric(app, "cost", { rules: [sameDates(stops("Spend", "2026-11-30"), stops("Results", "2026-11-20", "2026-12-01"))] });
  const gap = await found([leads, cost], leads.key, MONDAY, ...NOVEMBER);
  assert.deepEqual([gap.mark.problemKinds, gap.owner], [["rule:No missing days"], []]);
  assert.match(gap.claude[0], /^No data for 3 days: Nov 28, 2026 to Nov 30, 2026\./);
  const apart = await found([leads, cost], cost.key, MONDAY, ...NOVEMBER);
  assert.deepEqual([apart.mark.problemKinds, apart.owner], [["rule:Same last day"], []]);
});

const side = (label: string, ...channels: string[]) => ({ label, channels: () => channels });

Deno.test("a channel with clicks and no conversions passes, and one with conversions and no clicks does not", async () => {
  const app = fresh();
  const quiet = metric(app, "quiet", { rules: [sameChannels(side("Conversions", "meta"), side("Clicks", "meta", "tiktok"))] });
  const wrong = metric(app, "wrong", { rules: [sameChannels(side("Conversions", "meta", "email"), side("Clicks", "meta", "tiktok"))] });
  assert.deepEqual((await found([quiet, wrong], quiet.key)).mark.problems, []);
  const got = await found([quiet, wrong], wrong.key);
  assert.deepEqual(got.mark.problems, ["Conversions include email, which has no clicks."]);
  assert.equal(got.claude.length, 1);
  assert.deepEqual(got.owner, []);
});

function twoPlaces() {
  const app = fresh();
  const here = metric("funnel", `${app}-sqls`, { label: "SQLs", value: () => 120 });
  const there = metric("growth-report", `${app}-sqls`, { label: "SQLs", value: () => 123, rules: [sameAs(here.key)] });
  const apps = [{ app: "funnel", metrics: [here] }, { app: "growth-report", metrics: [there] }];
  return { here, there, apps };
}

Deno.test("two places that disagree go to the owner, and the wording names both", async () => {
  const { there, apps } = twoPlaces();
  const [, got] = await evaluate(YEAR[0], YEAR[1], { apps, today: MONDAY });
  assert.equal(got.mark.key, there.key);
  assert.equal(got.mark.status, "problem");
  assert.deepEqual(got.mark.problemKinds, ["differ"]);
  assert.deepEqual(got.forClaude, []);
  assert.deepEqual(got.forOwner, ["SQLs: SQLs on the growth report page is 123, but SQLs on the funnel page is 120 for the same dates."]);
  assert.equal(fixSentence(got.mark), undefined);
});

Deno.test("a number that only uses late data shows no mark, and one that uses a mistake does", async () => {
  const app = fresh();
  const late = upTo(app, "spend", "2026-12-01");
  const both = metric(app, "both", { uses: [late.key] });
  const top = metric(app, "top", { uses: [both.key] });
  const wrong = metric(app, "clicks", { rules: [sameChannels(side("Conversions", "email"), side("Clicks", "meta"))] });
  const rate = metric(app, "rate", { uses: [late.key, wrong.key] });
  const metrics = [late, both, top, wrong, rate];
  assert.notEqual(await badge(metrics, late.key), "");
  assert.equal(await badge(metrics, both.key), "");
  assert.equal(await badge(metrics, top.key), "");
  assert.deepEqual((await found(metrics, both.key)).mark.inherited, ["spend is waiting for new data."]);
  const marked = (await found(metrics, rate.key)).mark;
  assert.equal(marked.status, "problem");
  assert.equal(marked.inheritedFrom, "clicks");
  assert.match(await badge(metrics, rate.key), /data-checks-fix="clicks \(/);
});

Deno.test("the watch tells the owner once about late data and two places, and asks Claude nothing", async () => {
  const app = fresh();
  const sent: { title: string; body: string }[] = [];
  const { apps } = twoPlaces();
  const late = [upTo(app, "spend", "2026-12-01"), upTo(app, "leads", "2026-12-01")];
  const ctx = { signal: new AbortController().signal, agent: () => Promise.reject(new Error("no run expected")) };
  const io: WatchIO = { apps: [...apps, { app, metrics: late }], today: MONDAY, send: (_, note) => Promise.resolve(void sent.push(note)) };
  assert.equal((await watch(ctx, null, io)).asked, 0);
  await watch(ctx, null, io);
  assert.deepEqual(sent.map((note) => note.title).sort(), ["A number doesn't match", "Data hasn't arrived"]);
  assert.equal(sent.find((note) => note.title === "Data hasn't arrived")!.body, "spend and leads: Nothing has come in since December 1.");
});
