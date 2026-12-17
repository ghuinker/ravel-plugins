import assert from "node:assert/strict";
import checksPage from "./index.ts";
import Pane from "./pane.ts";
import { setShow, stop, resume } from "./actions.ts";
import { approveDefinition, checksOn, loadChecks, pushReply, recordTotals, setChecksOn, OFF_REPLY } from "./api.ts";
import { approvalOf } from "./db.ts";
import { testing } from "./env.ts";
import { claude, ctxFor, daily, fresh, metric, opts, owner } from "./testkit.ts";

const html = async (value: unknown): Promise<string> => {
  const done = await value;
  return typeof done === "string" ? done : (done as { value: string }).value;
};

async function setup() {
  const app = fresh();
  const sqls = metric(app, "sqls", { days: daily("2026-01-01", "2026-12-16") });
  const clicks = metric(app, "clicks", { days: daily("2026-01-01", "2026-12-16") });
  const rate = metric(app, "rate", { uses: [clicks.key], value: () => 2 });
  const o = opts(sqls, clicks, rate);
  testing.apps = o.apps;
  testing.noRefresh = true;
  setChecksOn(true);
  return { sqls, clicks, rate, o };
}

Deno.test("the Checks page shows nothing to a visitor and an empty state when no app has checks", async () => {
  testing.apps = [];
  testing.noRefresh = true;
  setChecksOn(true);
  assert.equal((await html(await checksPage(ctxFor("visitor")))).trim(), "");
  assert.match(await html(await checksPage(ctxFor("member"))), /No checks yet/);
});

Deno.test("the Checks page lists problems first and gives the confirm list to a member only", async () => {
  const { sqls, clicks, o } = await setup();
  await approveDefinition(clicks.key, "Natalie", clicks.definition, o);
  await recordTotals([{ metric: clicks.key, from: "2026-01-01", to: "2026-11-30", value: 5, how: "report" }], claude, o);
  const page = await html(await checksPage(ctxFor("member")));
  assert.ok(page.indexOf("Needs a look") < page.indexOf("Not checked yet"), "problems come before unchecked");
  assert.match(page, /Confirm /);
  assert.match(page, new RegExp(sqls.label));
  const agent = await html(await checksPage(ctxFor("agent")));
  assert.doesNotMatch(agent, /Confirm /, "no confirm list for Claude's browser");
});

Deno.test("turning checks off keeps totals and approvals, and turning them on again brings the marks back", async () => {
  const { sqls, o } = await setup();
  await approveDefinition(sqls.key, "Natalie", sqls.definition, o);
  await recordTotals([{ metric: sqls.key, from: "2026-01-01", to: "2026-11-30", value: 3000, how: "report" }], claude, o);
  const ctx = (flag: boolean) => ({ ...owner, ...(flag ? {} : {}) });
  await setShow(ctxFor("member", {}, { on: "0" }));
  assert.equal(checksOn(), false);
  const off = await loadChecks(ctx(true), "2026-01-01", "2026-12-31", o);
  assert.equal(off.mark(sqls.key), undefined);
  assert.deepEqual(off.all(), []);
  assert.equal(await pushReply("x", "2026-01-01", "2026-12-31", { ...o, enabled: false }), OFF_REPLY);
  assert.match(await html(await checksPage(ctxFor("member"))), /Checks are off/);
  await recordTotals([{ metric: sqls.key, from: "2026-01-01", to: "2026-01-31", value: 10, how: "report" }], claude, o);
  await setShow(ctxFor("member", {}, { on: "1" }));
  assert.equal(checksOn(), true);
  const back = (await loadChecks(ctx(true), "2026-01-01", "2026-12-31", o)).mark(sqls.key)!;
  assert.ok(approvalOf(sqls.key), "approval kept");
  assert.equal(back.gaps.length, 2, "totals kept, including the one sent while off");
});

Deno.test("only a signed-in member changes the switch, and the Settings pane disables it for others", async () => {
  await setup();
  for (const who of ["agent", "token", "visitor"] as const) {
    const ctx = ctxFor(who, {}, { on: "0" });
    await setShow(ctx);
    assert.match(String(ctx.signals.ckError), /Only a signed-in team member/, who);
    assert.equal(checksOn(), true, who);
  }
  assert.doesNotMatch(await html(await Pane(ctxFor("member"))), /\sdisabled\s/);
  assert.match(await html(await Pane(ctxFor("agent"))), /\sdisabled\s/);
});

Deno.test("a stopped number is listed under Not checked with a way back, and a number using it is unchecked", async () => {
  const { clicks, rate, o } = await setup();
  await stop(ctxFor("member", {}, { key: clicks.key }));
  const checks = await loadChecks(owner, "2026-01-01", "2026-12-31", o);
  assert.equal(checks.mark(clicks.key), undefined);
  assert.equal(checks.mark(rate.key)!.status, "unchecked");
  const page = await html(await checksPage(ctxFor("member")));
  assert.match(page, /Check again/);
  assert.doesNotMatch(await html(await checksPage(ctxFor("agent"))), /Check again/);
  await resume(ctxFor("member", {}, { key: clicks.key }));
  assert.ok((await loadChecks(owner, "2026-01-01", "2026-12-31", o)).mark(clicks.key));
});
