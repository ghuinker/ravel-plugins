import { argText, signalText } from "@ravel/action.ts";
import type { Ctx } from "@ravel/types.ts";
import { loadApps } from "./env.ts";
import { isDate } from "./dates.ts";
import { approveDefinition, resumeChecking, stopChecking } from "./api.ts";
import { setChecksOn } from "./enabled.ts";
import { asMember, refreshPages } from "./guard.ts";
import { recordTotals, removeTotal } from "./totals.ts";
import type { How } from "./types.ts";

export const PERIOD = /^(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2})$/;
const HOWS = ["list", "report", "query"];

/** A short fingerprint of a definition, so a button can name the text the person saw without carrying it in a URL. */
export function fingerprint(text: string): string {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash.toString(36);
}

const keyArg = (ctx: Ctx) => argText(ctx, "key");

function numberFrom(text: string): number {
  const value = Number(text.replace(/[,$\s]/g, ""));
  if (!text || !Number.isFinite(value)) throw new Error("Type the source's total as a number.");
  return value;
}

async function save(ctx: Ctx, key: string, period: string, valueText: string, how: string, note: string, name: string) {
  const found = PERIOD.exec(period);
  if (!found) throw new Error("Pick the month this total is for.");
  if (!HOWS.includes(how)) throw new Error("Say whether it came from a list, a report or a query.");
  await recordTotals([{ metric: key, from: found[1], to: found[2], value: numberFrom(valueText), how: how as How, note }], { by: "person", name });
}

export async function approve(ctx: Ctx) {
  const key = keyArg(ctx);
  const done = await asMember(ctx, async (name) => {
    const metric = (await loadApps()).flatMap((app) => app.metrics).find((m) => m.key === key);
    if (!metric) throw new Error(`No number named ${key}`);
    if (fingerprint(metric.definition) !== argText(ctx, "seen")) throw new Error(`The definition of ${key} changed since you read it. Read it again, then approve.`);
    await approveDefinition(key, name, metric.definition);
  });
  if (done) refreshPages();
}

export async function total(ctx: Ctx) {
  const done = await asMember(ctx, (name) =>
    save(ctx, keyArg(ctx), signalText(ctx, "ckperiod"), signalText(ctx, "ckvalue"), signalText(ctx, "ckhow") || "report", signalText(ctx, "cknote"), name));
  if (!done) return;
  for (const signal of ["ckperiod", "ckvalue", "cknote"]) ctx.signals[signal] = "";
  refreshPages();
}

const FIELD = /^cm\d+$/;

export async function confirm(ctx: Ctx) {
  const field = argText(ctx, "field");
  const period = `${argText(ctx, "gfrom")}|${argText(ctx, "gto")}`;
  const done = await asMember(ctx, (name) => {
    if (!FIELD.test(field)) throw new Error("Unknown field.");
    return save(ctx, keyArg(ctx), period, signalText(ctx, field), "report", "", name);
  });
  if (!done) return;
  ctx.signals[field] = "";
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

export async function resume(ctx: Ctx) {
  const done = await asMember(ctx, () => resumeChecking(keyArg(ctx)));
  if (done) refreshPages();
}

export async function setShow(ctx: Ctx) {
  const on = argText(ctx, "on") === "1";
  const done = await asMember(ctx, () => {
    setChecksOn(on);
  });
  if (done) refreshPages();
}

export const actions = { approve, total, confirm, remove, stop, resume, setShow };
