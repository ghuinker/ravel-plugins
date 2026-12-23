import assert from "node:assert/strict";
import { approve, approveAll, fingerprint, remove, stop, total } from "./actions.ts";
import { loadChecks } from "./page.ts";
import { approvalOf, stoppedRows } from "./db.ts";
import { testing } from "./env.ts";
import { type Caller, ctxFor, fresh, metric, opts, owner } from "./testkit.ts";

const from = "2026-01-01";
const to = "2026-12-31";
const signals = () => ({ ckperiod: "2026-01-01|2026-11-30", ckvalue: "3,000", ckhow: "report", cknote: "HubSpot report" });

function setup(unit: "count" | "money" = "count") {
  const app = fresh();
  const sqls = metric(app, "sqls", { unit });
  testing.apps = opts(sqls).apps;
  testing.noRefresh = true;
  return { sqls, o: opts(sqls), key: sqls.key, seen: fingerprint(sqls.definition) };
}

const markNow = async (o: ReturnType<typeof opts>, key: string) => (await loadChecks(owner, from, to, o)).mark(key)!;

Deno.test("every change is refused without a signed-in member: no person, an outsider, Claude's browser, a visitor", async () => {
  const { o, key, seen } = setup();
  for (const who of ["agent", "token", "outsider", "visitor"] as Caller[]) {
    const calls = [
      [approve, ctxFor(who, {}, { key, seen })],
      [total, ctxFor(who, {}, { key }, signals())],
      [remove, ctxFor(who, {}, { key, gfrom: "2026-01-01", gto: "2026-11-30" })],
      [stop, ctxFor(who, {}, { key })],
      [approveAll, ctxFor(who, {}, { seen: `${key}:${seen}` })],
    ] as const;
    for (const [run, ctx] of calls) {
      await run(ctx);
      assert.match(String(ctx.signals.ckError), /Only a signed-in team member/, `${who} refused`);
    }
  }
  assert.equal(approvalOf(key), undefined);
  assert.equal(stoppedRows().some((row) => row.metric === key), false);
  assert.equal((await markNow(o, key)).gaps.length, 0);
});

Deno.test("a member approves, types a total, removes it and stops, under their own name", async () => {
  const { o, key, seen } = setup();
  const ok = ctxFor("member", {}, { key, seen });
  await approve(ok);
  assert.equal(ok.signals.ckError, "");
  assert.equal(approvalOf(key)?.person, "Dana");

  const typed = ctxFor("member", {}, { key }, signals());
  await total(typed);
  assert.equal(typed.signals.ckError, "");
  assert.equal(typed.signals.ckvalue, "");
  const mark = await markNow(o, key);
  assert.equal(mark.gaps[0].total, 3000);
  assert.equal(mark.gaps[0].name, "Dana");
  assert.equal(mark.gaps[0].by, "person");

  await remove(ctxFor("member", {}, { key, gfrom: "2026-01-01", gto: "2026-11-30" }));
  assert.equal((await markNow(o, key)).gaps.length, 0);
  await stop(ctxFor("member", {}, { key }));
  assert.equal(await markNow(o, key), undefined);
});

Deno.test("a money total is typed in dollars", async () => {
  const { o, key } = setup("money");
  await total(ctxFor("member", {}, { key }, { ...signals(), ckvalue: "$3,800.50" }));
  assert.equal((await markNow(o, key)).gaps[0].total, 380050);
});

Deno.test("approve refuses when the definition changed since the person read it", async () => {
  const { key } = setup();
  const ctx = ctxFor("member", {}, { key, seen: fingerprint("an old definition") });
  await approve(ctx);
  assert.match(String(ctx.signals.ckError), /changed since you read it/);
});

Deno.test("approveAll approves every definition it names, or none when one of them changed", async () => {
  const app = fresh();
  const numbers = ["revenue", "orders", "refunds", "visits"].map((name) => metric(app, name));
  testing.apps = opts(...numbers).apps;
  testing.noRefresh = true;
  const seen = numbers.map((m) => `${m.key}:${fingerprint(m.definition)}`);
  const stale = ctxFor("member", {}, { seen: [...seen.slice(0, 3), `${numbers[3].key}:${fingerprint("an old definition")}`].join(",") });
  await approveAll(stale);
  assert.match(String(stale.signals.ckError), /The definition of visits changed since you read it, so nothing was approved/);
  assert.deepEqual(numbers.map((m) => approvalOf(m.key)), [undefined, undefined, undefined, undefined]);
  const ok = ctxFor("member", {}, { seen: seen.slice(0, 3).join(",") });
  await approveAll(ok);
  assert.equal(ok.signals.ckError, "");
  assert.deepEqual(numbers.map((m) => approvalOf(m.key)?.person), ["Dana", "Dana", "Dana", undefined]);
});
