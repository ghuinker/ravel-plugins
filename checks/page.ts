import type { Raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { markButton } from "./mark.ts";
import { saveApproval, saveStopped } from "./db.ts";
import { checkRange } from "./dates.ts";
import { findMetric, loadApps, makeEnv, siteToday, type Options } from "./env.ts";
import { failing, markFor } from "./status.ts";
import type { Mark, Status } from "./types.ts";

const ORDER: Status[] = ["problem", "off", "unchecked", "matched"];

export type Checks = {
  from: string;
  to: string;
  /** The mark for one number, or undefined for a visitor, a stopped number or a key with no check. */
  mark(key: string): Mark | undefined;
  /** Every mark, problems first. */
  all(): Mark[];
  /** Put right after a number: nothing unless it is off or has a problem, else the mark that opens its panel. */
  badge(key: string): Raw | "";
};

const NONE: Checks = { from: "", to: "", mark: () => undefined, all: () => [], badge: () => "" };

/** Loads the checks once for a page showing from..to. A visitor gets nothing. */
export async function loadChecks(ctx: Pick<Ctx, "owner" | "at" | "person">, from: string, to: string, opts: Options = {}): Promise<Checks> {
  if (!ctx.owner) return NONE;
  checkRange(from, to);
  const env = makeEnv(await loadApps(opts), opts.today ?? siteToday(ctx.at));
  const running = (key: string) => env.metrics.has(key) && !env.stopped.has(key);
  const mark = (key: string) => running(key) ? markFor(env, key, from, to) : undefined;
  return {
    from,
    to,
    mark,
    all: () => [...env.metrics.keys()].filter(running).map((key) => markFor(env, key, from, to))
      .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.label.localeCompare(b.label)),
    badge(key) {
      const found = mark(key);
      if (!found || !failing(found)) return "";
      const used = found.uses.map((use) => mark(use.key)).filter((sub) => sub !== undefined);
      // why: only Claude's own browser and the publish check get the fix text, so it never sits in a person's HTML
      return markButton(found, ctx.person ? [] : [found, ...used]);
    },
  };
}

/** A person stops checking one number: no mark and no evaluation. Saved totals and the approval stay. */
export async function stopChecking(key: string, person: string, opts: Options & { at?: number } = {}): Promise<void> {
  await findMetric(key, opts);
  if (!person.trim()) throw new Error("Stopping a check needs a person's name.");
  saveStopped(key, person.trim(), opts.at ?? Date.now());
}

/** The person approves the definition text they saw. It is refused when the definition has changed since. */
export async function approveDefinition(key: string, person: string, seen: string, opts: Options & { at?: number } = {}): Promise<void> {
  const metric = await findMetric(key, opts);
  if (!person.trim()) throw new Error("Approving needs a person's name.");
  if (!metric.definition.trim()) throw new Error(`${key} has no definition to approve.`);
  if (metric.definition !== seen) throw new Error(`The definition of ${key} changed since you read it. Read it again, then approve.`);
  saveApproval(key, metric.definition, person.trim(), opts.at ?? Date.now());
}
