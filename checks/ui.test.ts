import assert from "node:assert/strict";
import { fingerprint } from "./actions.ts";
import { loadChecks, stopChecking } from "./page.ts";
import { approvalOf, approvals, stoppedRows } from "./db.ts";
import { testing } from "./env.ts";
import { recordTotals } from "./totals.ts";
import { approve as approveAll, ctxFor, daily, fresh, metric, opts, owner } from "./testkit.ts";
import { dbFor } from "@ravel/spacedb.ts";
import { actions as cardActions, card } from "./card.ts";
import { actions as panelActions, panel } from "./panel.ts";

const text = (value: unknown): string => typeof value === "string" ? value : (value as { value: string }).value;
const range = { from: "2026-01-01", to: "2026-12-31" };

function setup() {
  const app = fresh();
  const sqls = metric(app, "sqls", { days: daily("2026-01-01", "2026-12-16") });
  const o = opts(sqls);
  testing.apps = o.apps;
  testing.noRefresh = true;
  return { app, sqls, o, props: { key: sqls.key, ...range } };
}

const offBy340 = (key: string, o: ReturnType<typeof opts>) => recordTotals([{ metric: key, from: "2026-01-01", to: "2026-11-30", value: 3000, how: "report" }], { by: "claude" }, o);
const badge = async (key: string, o: ReturnType<typeof opts>, ctx = owner) => text((await loadChecks(ctx, range.from, range.to, o)).badge(key));

const primaries = (html: string) => html.split("bg-[var(--ui-accent)]").length - 1;

const askCard = async (app: string, at?: number) => {
  const ctx = ctxFor("member");
  return text(await card({ ...ctx, ref: `spaces/main/apps/${app}/checks-card`, at: at ?? ctx.at }));
};

Deno.test("an off number gets a named button that opens its panel", async () => {
  const { sqls, o } = setup();
  await offBy340(sqls.key, o);
  const html = await badge(sqls.key, o);
  assert.match(html, /<button type="button" aria-label="sqls: off by 340"/);
  assert.match(html, /data-tip="Off by 340"/);
  assert.match(html, /data-checks-mark="off"/);
  assert.match(html, /data-on:click=.*checks\/panel/);
  assert.match(html, /h-10 min-w-10/);
});

Deno.test("matched, unchecked, typed-in and stopped numbers show nothing", async () => {
  const app = fresh();
  const good = metric(app, "good");
  const open = metric(app, "open");
  const typed = metric(app, "typed", { value: () => undefined, typedIn: () => true });
  const off = metric(app, "off");
  const o = opts(good, open, typed, off);
  testing.apps = o.apps;
  testing.noRefresh = true;
  await recordTotals([{ metric: good.key, from: "2026-01-01", to: "2026-11-30", value: 3340, how: "report" }], { by: "claude" }, o);
  await approveAll(o, good.key);
  await offBy340(off.key, o);
  const checks = await loadChecks(owner, "2026-01-01", "2026-11-30", o);
  assert.equal(checks.mark(good.key)!.status, "matched");
  assert.equal(checks.mark(open.key)!.status, "unchecked");
  for (const m of [good, open, typed]) assert.equal(text(checks.badge(m.key)), "", m.key);
  await stopChecking(off.key, "Dana", o);
  assert.equal(await badge(off.key, o), "");
});

Deno.test("a visitor gets no mark, panel or card", async () => {
  const { sqls, o, props } = setup();
  await offBy340(sqls.key, o);
  const visitor = ctxFor("visitor", props);
  assert.equal(await badge(sqls.key, o, visitor), "");
  for (const view of [panel, card]) assert.equal(text(await view(visitor)), "");
});

Deno.test("the panel says what is off and offers approve, the total, explain and stop", async () => {
  const { sqls, o, props } = setup();
  await offBy340(sqls.key, o);
  const html = text(await panel(ctxFor("member", props)));
  assert.match(html, /Off by 340/);
  assert.match(html, /The page says 3,340\. The report says 3,000\./);
  assert.match(html, />Approve</);
  assert.match(html, /From your Claude/);
  assert.match(html, /Type in a total/);
  assert.match(html, /Explain in chat/);
  assert.match(html, /Stop checking this/);
  assert.match(html, /The mark goes away\. Ask Claude to check it again any time\./);
  assert.doesNotMatch(html, /Settings/);
  assert.doesNotMatch(html, /\/checks"|Copy the fix|data-checks-fix/);
  const asAgent = text(await panel(ctxFor("agent", props)));
  assert.doesNotMatch(asAgent, />Approve<|Stop checking this|Save total|Remove/);
  assert.match(asAgent, /Explain in chat/);
});

Deno.test("a person's total carries their name and a Remove", async () => {
  const { sqls, o, props } = setup();
  await recordTotals([{ metric: sqls.key, from: "2026-01-01", to: "2026-11-30", value: 3000, how: "report" }], { by: "person", name: "Dana" }, o);
  const html = text(await panel(ctxFor("member", props)));
  assert.match(html, /Typed in by Dana/);
  assert.match(html, /aria-label="Remove the total for/);
});

Deno.test("approve, total, remove and stop refuse Claude's browser, tokens and visitors, and work for a member", async () => {
  const { sqls, o, props } = setup();
  const key = sqls.key;
  const seen = fingerprint(sqls.definition);
  const signals = () => ({ ckperiod: "2026-01-01|2026-11-30", ckvalue: "3,000", ckhow: "report", cknote: "" });
  for (const who of ["agent", "token", "visitor"] as const) {
    const calls = [
      [panelActions.approve, ctxFor(who, props, { key, seen })],
      [cardActions.approve, ctxFor(who, {}, { key, seen })],
      [panelActions.total, ctxFor(who, props, { key }, signals())],
      [panelActions.remove, ctxFor(who, props, { key, gfrom: "2026-01-01", gto: "2026-11-30" })],
      [panelActions.stop, ctxFor(who, props, { key })],
      [cardActions.approveAll, ctxFor(who, {}, { seen: `${key}:${seen}` })],
    ] as const;
    for (const [run, ctx] of calls) {
      await run(ctx);
      assert.match(String(ctx.signals.ckError), /Only a signed-in team member/, `${who} refused`);
    }
  }
  assert.equal(approvalOf(key), undefined);

  const typed = ctxFor("member", props, { key }, signals());
  await panelActions.total(typed);
  assert.equal(typed.signals.ckError, "");
  const gap = (await loadChecks(owner, range.from, range.to, o)).mark(key)!.gaps[0];
  assert.deepEqual([gap.name, gap.by, gap.total], ["Dana", "person", 3000]);
  await panelActions.remove(ctxFor("member", props, { key, gfrom: "2026-01-01", gto: "2026-11-30" }));
  assert.equal((await loadChecks(owner, range.from, range.to, o)).mark(key)!.gaps.length, 0);
});

Deno.test("approve refuses when the definition changed since the person read it", async () => {
  const { sqls } = setup();
  const ctx = ctxFor("member", {}, { key: sqls.key, seen: fingerprint("an old definition") });
  await cardActions.approve(ctx);
  assert.match(String(ctx.signals.ckError), /changed since you read it/);
});

Deno.test("the card asks about each unapproved definition and drops approved ones an hour later", async () => {
  const { app, sqls, props } = setup();
  const asked = await askCard(app);
  assert.ok(asked.includes(sqls.definition));
  assert.match(asked, /That&#39;s right/);
  assert.match(asked, /Not quite/);
  assert.match(asked, /data-ask="About how &quot;sqls&quot; is counted/);
  assert.doesNotMatch(asked, /These are all right|Don&#39;t check/);
  await cardActions.approve(ctxFor("member", props, { key: sqls.key, seen: fingerprint(sqls.definition) }));
  const saved = approvals().find((row) => row.metric === sqls.key)!;
  const soon = await askCard(app, saved.at + 1000);
  assert.match(soon, /Approved/);
  assert.doesNotMatch(soon, /That&#39;s right/);
  assert.match(await askCard(app, saved.at + 2 * 60 * 60 * 1000), /Every number&#39;s wording is approved/);
});

Deno.test("the card lists only its app's numbers and offers one button past three", async () => {
  const sales = fresh();
  const other = fresh();
  const numbers = ["revenue", "orders", "refunds"].map((name) => metric(sales, name));
  const elsewhere = metric(other, "leads");
  testing.apps = [...opts(...numbers).apps, ...opts(elsewhere).apps];
  testing.noRefresh = true;
  const three = await askCard(sales);
  assert.ok(three.includes(numbers[2].definition));
  assert.ok(!three.includes(elsewhere.definition));
  assert.doesNotMatch(three, /These are all right/);
  assert.equal(primaries(three), 3);
  assert.match(await askCard("nothing"), /No numbers to check yet/);

  numbers.push(metric(sales, "visits"), metric(sales, "spend"));
  testing.apps = [...opts(...numbers).apps, ...opts(elsewhere).apps];
  const five = await askCard(sales);
  assert.ok(five.indexOf("These are all right") < five.indexOf(numbers[0].definition));
  assert.equal(primaries(five), 1);
  const seen = numbers.map((m) => `${m.key}:${fingerprint(m.definition)}`).join(",");
  assert.ok(five.includes(encodeURIComponent(seen)) || five.includes(seen.replaceAll(":", "%3A").replaceAll(",", "%2C")), five);
  await cardActions.approveAll(ctxFor("member", {}, { seen }));
  assert.deepEqual(numbers.map((m) => approvalOf(m.key)?.person), Array(5).fill("Dana"));
  assert.equal(approvalOf(elsewhere.key), undefined);
});

Deno.test("the manual's statements stop a number and check it again", async () => {
  const { sqls, o } = setup();
  await offBy340(sqls.key, o);
  await stopChecking(sqls.key, "Dana", o);
  assert.equal(await badge(sqls.key, o), "");
  const manual = Deno.readTextFileSync(new URL("./README.md", import.meta.url));
  const statements = [...manual.matchAll(/`sqlite3 \.\.\/spaces\/main\/data\.db "(.+?)"`/g)].map((found) => found[1]);
  assert.equal(statements.length, 2);
  for (const statement of statements) {
    dbFor("main").exec(statement.replace("sales.orders", sqls.key));
    assert.equal(stoppedRows().some((row) => row.metric === sqls.key), statement.startsWith("INSERT"), statement);
  }
  assert.match(await badge(sqls.key, o), /off by 340/);
});
