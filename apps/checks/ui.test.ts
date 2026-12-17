import assert from "node:assert/strict";
import type { Ctx } from "@ravel/types.ts";
import { approve, fingerprint, remove, stop, total } from "./actions.ts";
import { loadChecks, recordTotals, resumeChecking, type Metric } from "./api.ts";
import { testing } from "./env.ts";
import panel from "./panel.ts";
import { approvalOf } from "./db.ts";
import { claude, ctxFor, daily, fresh, metric, opts, owner } from "./testkit.ts";

const text = (value: unknown): string => typeof value === "string" ? value : (value as { value: string }).value;

const range = { from: "2026-01-01", to: "2026-12-31" };

async function setup() {
  const app = fresh();
  const sqls = metric(app, "sqls", { days: daily("2026-01-01", "2026-12-16") });
  const o = opts(sqls);
  testing.apps = o.apps;
  testing.noRefresh = true;
  return { app, sqls, o, props: { key: sqls.key, ...range } };
}

Deno.test("a mark is a button with a name for screen readers, in every state", async () => {
  const { sqls, o } = await setup();
  await recordTotals([{ metric: sqls.key, from: "2026-01-01", to: "2026-11-30", value: 3000, how: "report" }], { by: "claude" }, o);
  const checks = await loadChecks(owner, range.from, range.to, o);
  const html = text(checks.badge(sqls.key));
  assert.match(html, /<button type="button" aria-label="sqls: off by 340"/);
  assert.match(html, /data-checks-mark="off"/);
  assert.match(html, /data-tip="Off by 340"/);
  assert.match(html, /pointerenter/);
  assert.match(html, /focus/);
  assert.doesNotMatch(html, />Off by/);
  assert.doesNotMatch(html, /title=/);
  assert.match(html, /h-10 min-w-10/);
  assert.match(html, />!</);
  assert.match(text(checks.notice([sqls.key])), /1 number to check/);
});

Deno.test("a visitor sees no marks, no notice and no panel", async () => {
  const { sqls, o, props } = await setup();
  const visitor = await loadChecks({ owner: false, at: owner.at }, range.from, range.to, o);
  assert.equal(text(visitor.badge(sqls.key)), "");
  assert.equal(text(visitor.notice([sqls.key])), "");
  assert.equal(text(await panel(ctxFor("visitor", props))), "");
});

Deno.test("switching checks off hides marks, and on again brings them back with the saved totals", async () => {
  const { sqls, o } = await setup();
  await recordTotals([{ metric: sqls.key, from: "2026-01-01", to: "2026-11-30", value: 3000, how: "report" }], { by: "claude" }, o);
  const off = await loadChecks(owner, range.from, range.to, { ...o, enabled: false });
  assert.equal(off.on, false);
  assert.equal(text(off.badge(sqls.key)), "");
  assert.deepEqual(off.all(), []);
  const on = await loadChecks(owner, range.from, range.to, { ...o, enabled: true });
  assert.equal(on.mark(sqls.key)!.gaps.length, 1);
});

Deno.test("a stopped number has no mark, and a number that uses it is unchecked at best", async () => {
  const app = fresh();
  const clicks = metric(app, "clicks");
  const rate = metric(app, "rate", { uses: [clicks.key] });
  const o = opts(clicks, rate);
  testing.apps = o.apps;
  testing.noRefresh = true;
  const stopped = await ctxStop(clicks);
  assert.equal(stopped, true);
  const checks = await loadChecks(owner, range.from, range.to, o);
  assert.equal(text(checks.badge(clicks.key)), "");
  assert.deepEqual(checks.stopped().map((s) => [s.key, s.person]), [[clicks.key, "Natalie"]]);
  const mark = checks.mark(rate.key)!;
  assert.equal(mark.status, "unchecked");
  assert.match(mark.reason ?? "", /clicks is not being checked/);
  assert.match(mark.inherited[0], /is not being checked/);
  resumeChecking(clicks.key);
  assert.equal((await loadChecks(owner, range.from, range.to, o)).stopped().length, 0);
});

async function ctxStop(m: Metric) {
  const ctx = ctxFor("member", {}, { key: m.key });
  await stop(ctx);
  return ctx.signals.ckError === "";
}

Deno.test("approve, type a total, remove and stop are refused for Claude's browser, a token caller and a visitor, and work for a member", async () => {
  const { sqls, props } = await setup();
  const key = sqls.key;
  const seen = fingerprint(sqls.definition);
  for (const who of ["agent", "token", "visitor"] as const) {
    const signals = { ckperiod: "2026-01-01|2026-11-30", ckvalue: "3000", ckhow: "report", cknote: "" };
    const contexts = [
      [approve, ctxFor(who, props, { key, seen })],
      [total, ctxFor(who, props, { key }, signals)],
      [remove, ctxFor(who, props, { key, gfrom: "2026-01-01", gto: "2026-11-30" })],
      [stop, ctxFor(who, props, { key })],
    ] as const;
    for (const [run, ctx] of contexts) {
      await run(ctx);
      assert.match(String(ctx.signals.ckError), /Only a signed-in team member/, `${who} refused`);
    }
  }
  assert.equal(approvalOf(key), undefined);
  assert.equal((await loadChecks(owner, range.from, range.to, opts(sqls))).stopped().length, 0);
  assert.equal((await loadChecks(owner, range.from, range.to, opts(sqls))).mark(key)!.gaps.length, 0);

  const ok = ctxFor("member", props, { key, seen });
  await approve(ok);
  assert.equal(ok.signals.ckError, "");
  assert.equal(approvalOf(key)?.person, "Natalie");
  const typed = ctxFor("member", props, { key }, { ckperiod: "2026-01-01|2026-11-30", ckvalue: "3,000", ckhow: "report", cknote: "HubSpot report" });
  await total(typed);
  assert.equal(typed.signals.ckError, "");
  const mark = (await loadChecks(owner, range.from, range.to, opts(sqls))).mark(key)!;
  assert.equal(mark.gaps[0].name, "Natalie", "the name comes from the member");
  assert.equal(mark.gaps[0].by, "person");
  await remove(ctxFor("member", props, { key, gfrom: "2026-01-01", gto: "2026-11-30" }));
  assert.equal((await loadChecks(owner, range.from, range.to, opts(sqls))).mark(key)!.gaps.length, 0);
});

Deno.test("approve refuses when the definition changed since the person read it", async () => {
  const { sqls, props } = await setup();
  const ctx = ctxFor("member", props, { key: sqls.key, seen: fingerprint("an old definition") });
  await approve(ctx);
  assert.match(String(ctx.signals.ckError), /changed since you read it/);
});

Deno.test("the panel shows controls to a member and none to Claude's browser", async () => {
  const { sqls, o, props } = await setup();
  await recordTotals([{ metric: sqls.key, from: "2026-01-01", to: "2026-11-30", value: 3000, how: "report" }], { by: "claude" }, o);
  const asMember = text(await panel(ctxFor("member", props)));
  assert.match(asMember, /Approve this definition/);
  assert.match(asMember, /Stop checking this/);
  assert.match(asMember, /Save this total/);
  assert.match(asMember, /Copy the fix for my Claude/);
  assert.match(asMember, /Explain the gap/);
  assert.match(asMember, /Sent by Claude/);
  assert.match(asMember, /Off by 340/, "the panel leads with the same words as the tooltip");
  const asAgent = text(await panel(ctxFor("agent", props)));
  assert.doesNotMatch(asAgent, /Approve this definition|Stop checking this|Save this total|Remove/);
  assert.match(asAgent, /Explain the gap/);
});

Deno.test("claude totals are labelled in the panel and a person's carry their name and a Remove", async () => {
  const { sqls, o, props } = await setup();
  await recordTotals([{ metric: sqls.key, from: "2026-01-01", to: "2026-11-30", value: 3340, how: "report", note: "HubSpot" }], { by: "person", name: "Natalie" }, o);
  const html = text(await panel(ctxFor("member", props)));
  assert.match(html, /Confirmed by Natalie · report: HubSpot/);
  assert.match(html, /Remove/);
  void claude;
});
