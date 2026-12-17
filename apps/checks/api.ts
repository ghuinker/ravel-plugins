import type { Raw } from "@ravel/html.ts";
import { deleteStopped, saveApproval, saveStopped, stoppedRows } from "./db.ts";
import { checksOn } from "./enabled.ts";
import { markButton, noticeLink } from "./marks.ts";
import { isDate } from "./dates.ts";
import { loadApps, makeEnv, siteToday, type Options } from "./env.ts";
import { plural } from "./format.ts";
import { markFor, ownTrouble } from "./status.ts";
import type { Mark, Status } from "./types.ts";

export type * from "./types.ts";
export { monthEnd, monthStart } from "./dates.ts";
export { noDoubleCount, noMissingDays, partsAddUp, sameAs, sameDates } from "./rules.ts";
export { recordTotals, removeTotal, TOTALS_INPUT } from "./totals.ts";
export { NEVER_FIX, OFF_REPLY, pushReply } from "./reply.ts";
export { checksOn, setChecksOn } from "./enabled.ts";
export { perLoad } from "./load.ts";
export { markButton, noticeLink, sentence, shortLabel } from "./marks.ts";
export { canEdit } from "./guard.ts";
export type { Options } from "./env.ts";
export { approvalOf } from "./db.ts";

const ORDER: Status[] = ["problem", "off", "unchecked", "matched"];

export type Checks = {
  from: string;
  to: string;
  /** The mark for one number, or undefined for a visitor or a key with no check. */
  mark(key: string): Mark | undefined;
  /** "3 numbers to check" for the keys that are off or have a problem, or undefined when none are. */
  summary(keys: string[]): string | undefined;
  /** Every mark, problems first. Empty for a visitor. */
  all(): Mark[];
  /** False when the owner turned checks off in Settings: pages then show no marks. */
  on: boolean;
  /** The mark as a tap target that opens the panel; nothing for a visitor, a stopped number or when checks are off. The words show on hover and focus. */
  badge(key: string): Raw | "";
  /** A link such as "3 numbers to check", or nothing. */
  notice(keys: string[]): Raw | "";
  /** Numbers the owner stopped checking. */
  stopped(): { key: string; label: string; person: string; at: number }[];
  /** Numbers an app says it keeps (`stored`) that have no check. */
  withoutCheck(): { app: string; name: string }[];
};

const NOTHING: Omit<Checks, "on"> = { from: "", to: "", mark: () => undefined, summary: () => undefined, all: () => [], withoutCheck: () => [], badge: () => "", notice: () => "", stopped: () => [] };
const VISITOR: Checks = { ...NOTHING, on: false };

/** Loads the checks once for a page showing from..to. A visitor gets nothing. */
export async function loadChecks(ctx: { owner: boolean; at: number }, from: string, to: string, opts: Options = {}): Promise<Checks> {
  if (!ctx.owner) return VISITOR;
  if (!isDate(from) || !isDate(to) || from > to) throw new Error(`Bad dates for checks: ${from} to ${to}`);
  const on = opts.enabled ?? checksOn();
  const apps = await loadApps(opts);
  const env = makeEnv(apps, opts.today ?? siteToday(ctx.at));
  const running = (key: string) => env.metrics.has(key) && !env.stopped.has(key);
  const mark = (key: string) => on && running(key) ? markFor(env, key, from, to) : undefined;
  const all = () => !on ? [] : [...env.metrics.keys()].filter(running).map((key) => markFor(env, key, from, to)).sort(
    (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.label.localeCompare(b.label),
  );
  const badge = (key: string) => {
    const found = mark(key);
    if (!found || (opts.quiet && found.status === "unchecked" && !found.typedIn)) return "";
    return markButton(found);
  };
  const summary = (keys: string[]) => {
    const count = keys.filter((key) => {
      const found = mark(key);
      return !!found && ownTrouble(found);
    }).length;
    return count ? `${plural(count, "number")} to check` : undefined;
  };
  return {
    from,
    to,
    on,
    mark,
    all,
    badge,
    notice(keys) {
      const text = summary(keys);
      return text ? noticeLink(text) : "";
    },
    stopped() {
      const stops = new Map(stoppedRows().map((row) => [row.metric, row]));
      return [...env.metrics.values()].filter((metric) => stops.has(metric.key)).map((metric) => ({ key: metric.key, label: metric.label, person: stops.get(metric.key)!.person, at: stops.get(metric.key)!.at }));
    },
    summary,
    withoutCheck() {
      const checked = new Set(env.metrics.keys());
      return apps.flatMap((app) => app.stored.filter((name) => !checked.has(name)).map((name) => ({ app: app.app, name })));
    },
  };
}

/** A person stops checking one number: no mark, no part of a push reply. Saved totals and the approval stay. */
export async function stopChecking(key: string, person: string, opts: Options & { at?: number } = {}): Promise<void> {
  if (!(await loadApps(opts)).some((app) => app.metrics.some((m) => m.key === key))) throw new Error(`No number named ${key}`);
  if (!person.trim()) throw new Error("Stopping a check needs a person's name.");
  saveStopped(key, person.trim(), opts.at ?? Date.now());
}

export const resumeChecking = (key: string) => deleteStopped(key);

/** The person approves the definition text they saw. It is refused when the definition has changed since. */
export async function approveDefinition(key: string, person: string, seen: string, opts: Options & { at?: number } = {}): Promise<void> {
  const metric = (await loadApps(opts)).flatMap((app) => app.metrics).find((m) => m.key === key);
  if (!metric) throw new Error(`No number named ${key}`);
  if (!person.trim()) throw new Error("Approving needs a person's name.");
  if (!metric.definition.trim()) throw new Error(`${key} has no definition to approve.`);
  if (metric.definition !== seen) throw new Error(`The definition of ${key} changed since you read it. Read it again, then approve.`);
  saveApproval(key, metric.definition, person.trim(), opts.at ?? Date.now());
}

