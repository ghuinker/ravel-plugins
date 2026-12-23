import assert from "node:assert/strict";
import { evaluate } from "./evaluate.ts";
import { noMissingDays } from "./rules.ts";
import { stopChecking } from "./page.ts";
import { recordTotals } from "./totals.ts";
import { fixSentence, sentence, shortLabel } from "./words.ts";
import { approve, claude, daily, fresh, markOf, metric, opts, person, total } from "./testkit.ts";

const from = "2026-01-01";
const to = "2026-12-16";

function holed() {
  const days = daily(from, to);
  for (const day of ["2026-03-04", "2026-03-05", "2026-03-06"]) delete days[day];
  return { days, rule: noMissingDays((f, t) => Object.keys(days).filter((d) => d >= f && d <= t)) };
}

Deno.test("evaluate sends calculation problems to Claude and source differences to the owner", async () => {
  const app = fresh();
  const { days, rule } = holed();
  const broken = metric(app, "broken", { days, rules: [rule] });
  const off = metric(app, "off");
  const two = metric(app, "two");
  const throws = metric(app, "throws", { value: () => { throw new Error("table is gone"); } });
  const fine = metric(app, "fine");
  const o = opts(broken, off, two, throws, fine);
  await recordTotals([total(off, from, "2026-11-30", 3000)], claude, o);
  await recordTotals([total(two, from, "2026-11-30", 3340)], person, o);
  await recordTotals([total(two, from, "2026-11-30", 3000)], claude, { ...o, at: Date.now() + 10 });
  const found = new Map((await evaluate(from, to, o)).map((entry) => [entry.mark.key, entry]));

  assert.deepEqual(found.get(broken.key)!.forClaude, ["No data for 3 days: Mar 4, 2026 to Mar 6, 2026. Get the rows for those days from the report again."]);
  assert.deepEqual(found.get(broken.key)!.forOwner, []);
  assert.deepEqual(found.get(off.key)!.forClaude, []);
  assert.deepEqual(found.get(off.key)!.forOwner, ["off: For Jan 1, 2026 to Nov 30, 2026 the site says 3,340 and the report says 3,000."]);
  assert.deepEqual(found.get(two.key)!.forClaude, []);
  assert.match(found.get(two.key)!.forOwner[0], /^two: Dana says 3,340 and Claude says 3,000/);
  assert.match(found.get(throws.key)!.forClaude[0], /table is gone\. Fix the error in the code\.$/);
  assert.deepEqual([found.get(fine.key)!.forClaude, found.get(fine.key)!.forOwner], [[], []]);
});

Deno.test("evaluate leaves out stopped numbers", async () => {
  const app = fresh();
  const a = metric(app, "a");
  const b = metric(app, "b");
  const o = opts(a, b);
  await stopChecking(a.key, "Dana", o);
  assert.deepEqual((await evaluate(from, to, o)).map((entry) => entry.mark.key), [b.key]);
});

Deno.test("the fix sentence names the number, dates and calculation problem, and a source difference has none", async () => {
  const app = fresh();
  const { days, rule } = holed();
  const broken = metric(app, "Sales", { days, rules: [rule] });
  const off = metric(app, "off");
  const o = opts(broken, off);
  await recordTotals([total(off, from, "2026-11-30", 3000)], claude, o);
  assert.equal(
    fixSentence(await markOf(o, broken)),
    `Sales (${broken.key}) is calculated wrong for Jan 1, 2026 to Dec 16, 2026: No data for 3 days: Mar 4, 2026 to Mar 6, 2026.`,
  );
  assert.equal(fixSentence(await markOf(o, off)), undefined);
});

Deno.test("a gap that fails an outside total leads over a rule problem, a code error does not", async () => {
  const app = fresh();
  const { days, rule } = holed();
  const both = metric(app, "both", { days, rules: [rule] });
  const broke = metric(app, "broke", { days, rules: [rule, () => { throw new Error("boom"); }] });
  const o = opts(both, broke);
  await recordTotals([total(both, from, "2026-11-30", 3340), total(broke, from, "2026-11-30", 3340)], claude, o);
  const lead = await markOf(o, both);
  assert.equal(shortLabel(lead), "Off by 30");
  assert.equal(lead.name, "both: off by 30");
  const error = await markOf(o, broke);
  assert.equal(shortLabel(error), "Needs a look");
  assert.match(error.name, /^broke: problem, /);
});

Deno.test("a number whose only trouble is inherited says which number it uses", async () => {
  const app = fresh();
  const sqls = metric(app, "sqls");
  const rate = metric(app, "rate", { uses: [sqls.key] });
  const o = opts(sqls, rate);
  await approve(o, sqls.key, rate.key);
  await recordTotals([total(sqls, from, "2026-11-30", 3000)], claude, o);
  const mark = await markOf(o, rate);
  assert.equal(mark.inheritedOnly, true);
  assert.equal(shortLabel(mark), "Uses sqls");
  assert.equal(sentence(mark), "sqls is off. It has no problem of its own.");
});

Deno.test("a total where the site has no number says so", async () => {
  const app = fresh();
  const m = metric(app, "moved", { days: daily("2026-08-01", to) });
  const o = opts(m);
  await recordTotals([total(m, "2026-07-01", "2026-07-31", 310)], claude, o);
  const mark = await markOf(o, m, "2026-07-01", to);
  assert.equal(mark.status, "off");
  assert.equal(shortLabel(mark), "Site has none");
});
