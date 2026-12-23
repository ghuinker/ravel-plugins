import { argText, signalText } from "@ravel/action.ts";
import type { Ctx } from "@ravel/types.ts";
import { approveDefinition, stopChecking } from "./page.ts";
import { isDate } from "./dates.ts";
import { findMetric } from "./env.ts";
import { asMember, refreshPages } from "./guard.ts";
import { recordTotals, removeTotal } from "./totals.ts";
import type { How } from "./types.ts";

const PERIOD = /^(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2})$/;
const HOWS = ["list", "report", "query"];

/** A short fingerprint of a definition, so a button can name the text the person saw without carrying it in a URL. */
export function fingerprint(text: string): string {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash.toString(36);
}

const keyArg = (ctx: Ctx) => argText(ctx, "key");

/** What was typed, as a number; money is typed in dollars. */
function numberFrom(text: string): number {
  const value = Number(text.replace(/[,$%\s]/g, ""));
  if (!text || !Number.isFinite(value)) throw new Error("Type the source's total as a number.");
  return value;
}

export async function approve(ctx: Ctx) {
  const key = keyArg(ctx);
  const done = await asMember(ctx, async (name) => {
    const metric = await findMetric(key);
    if (fingerprint(metric.definition) !== argText(ctx, "seen")) throw new Error(`The definition of ${metric.label} changed since you read it. Read it again, then approve.`);
    await approveDefinition(key, name, metric.definition);
  });
  if (done) refreshPages();
}

/** Approves every definition a card listed, as `key:fingerprint` pairs, or none of them when one has changed since. */
export async function approveAll(ctx: Ctx) {
  const done = await asMember(ctx, async (name) => {
    const metrics = await Promise.all(argText(ctx, "seen").split(",").map(async (pair) => {
      const [key, print] = pair.split(":");
      const metric = await findMetric(key);
      if (fingerprint(metric.definition) !== print) throw new Error(`The definition of ${metric.label} changed since you read it, so nothing was approved. Read them again, then approve.`);
      return metric;
    }));
    for (const metric of metrics) await approveDefinition(metric.key, name, metric.definition);
  });
  if (done) refreshPages();
}

export async function total(ctx: Ctx) {
  const done = await asMember(ctx, async (name) => {
    const found = PERIOD.exec(signalText(ctx, "ckperiod"));
    if (!found) throw new Error("Pick the month this total is for.");
    const how = signalText(ctx, "ckhow") || "report";
    if (!HOWS.includes(how)) throw new Error("Say whether it came from a list, a report or a query.");
    const value = numberFrom(signalText(ctx, "ckvalue"));
    await recordTotals([{ metric: keyArg(ctx), from: found[1], to: found[2], value, how: how as How, note: signalText(ctx, "cknote") }], { by: "person", name });
  });
  if (!done) return;
  for (const signal of ["ckperiod", "ckvalue", "cknote"]) ctx.signals[signal] = "";
  refreshPages();
}

export async function remove(ctx: Ctx) {
  const from = argText(ctx, "gfrom");
  const to = argText(ctx, "gto");
  const done = await asMember(ctx, () => {
    if (!isDate(from) || !isDate(to)) throw new Error("Bad dates.");
    removeTotal(keyArg(ctx), from, to);
  });
  if (done) refreshPages();
}

export async function stop(ctx: Ctx) {
  const done = await asMember(ctx, (name) => stopChecking(keyArg(ctx), name));
  if (done) refreshPages();
}
