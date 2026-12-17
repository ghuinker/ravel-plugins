import { addDays } from "../../lib/time.ts";
import { inLoad } from "./load.ts";
import { covers, finishedMonths, mergeSpans, rangeText, type Span } from "./dates.ts";
import { fmt, messageOf, plural } from "./format.ts";
import type { Gap, LoadedMetric, Mark, Status, Total } from "./types.ts";

export type Env = {
  metrics: Map<string, LoadedMetric>;
  totals: Total[];
  approvals: Map<string, string>;
  stopped: Set<string>;
  today: string;
  cache: Map<string, Mark>;
  values: Map<string, number | undefined>;
};

const RANK: Record<Status, number> = { matched: 0, unchecked: 1, off: 2, problem: 3 };
const EPSILON = 1e-6;

export function addProblem(mark: Mark, kind: string, text: string) {
  mark.problems.push(text);
  mark.problemKinds.push(kind);
}

const worse = (a: Status, b: Status) => RANK[b] > RANK[a] ? b : a;

export function readValue(env: Env, key: string, from: string, to: string): number | undefined {
  const metric = env.metrics.get(key);
  if (!metric) throw new Error(`No number named ${key}`);
  const id = `${key}|${from}|${to}`;
  if (env.values.has(id)) return env.values.get(id);
  const value = metric.value(from, to);
  env.values.set(id, value);
  return value;
}

type Period = { total: Total; other?: Total };

/** One total per period: the newest from a person if there is one, else the newest from Claude. `other` is the newest from the side that lost. */
export function periods(totals: Total[], key: string): Period[] {
  const byPeriod = new Map<string, { person?: Total; claude?: Total }>();
  for (const total of totals) {
    if (total.metric !== key) continue;
    const id = `${total.from}|${total.to}`;
    const entry = byPeriod.get(id) ?? {};
    entry[total.by] = total;
    byPeriod.set(id, entry);
  }
  return [...byPeriod.values()].map(({ person, claude }) => ({ total: (person ?? claude)!, other: person ? claude : undefined }));
}

export const worstGap = (mark: Mark): Gap | undefined =>
  mark.gaps.filter((gap) => !gap.ok).sort((a, b) => Math.abs(b.gap ?? b.total) - Math.abs(a.gap ?? a.total))[0];

/** The gap a problem or off number leads with: its failed outside total, unless a code error or a person-and-Claude disagreement comes first. */
export function leadGap(mark: Mark): Gap | undefined {
  if (mark.status !== "problem" && mark.status !== "off") return undefined;
  if (mark.problemKinds.some((kind) => kind === "error" || kind === "disagree")) return undefined;
  return worstGap(mark);
}

/** Off or in trouble for its own reasons, which is what the notice counts. */
export const ownTrouble = (mark: Mark) => (mark.status === "problem" || mark.status === "off") && !mark.inheritedOnly;

function accessibleName(mark: Mark): string {
  const worst = leadGap(mark);
  if (mark.inheritedOnly) return `${mark.label}: uses ${mark.inheritedFrom}. ${mark.inherited[0] ?? ""}`.trim();
  if (worst && worst.gap !== undefined) return `${mark.label}: off by ${fmt(Math.abs(worst.gap), mark.unit)}`;
  if (mark.status === "matched") return `${mark.label}: matches the source${mark.through ? ` through ${mark.through}` : ""}`;
  if (mark.status === "off") {
    return worst?.gap === undefined ? `${mark.label}: off` : `${mark.label}: off by ${fmt(Math.abs(worst.gap), mark.unit)}`;
  }
  if (mark.status === "problem") return `${mark.label}: problem, ${mark.problems[0] ?? mark.inherited[0] ?? "see details"}`;
  return mark.typedIn ? `${mark.label}: typed in` : `${mark.label}: not checked, ${(mark.reason ?? "no total yet").toLowerCase()}`;
}

export function markFor(env: Env, key: string, from: string, to: string, stack: string[] = []): Mark {
  const cacheKey = `${key}|${from}|${to}`;
  const cached = env.cache.get(cacheKey);
  if (cached) return cached;
  const metric = env.metrics.get(key);
  if (!metric) throw new Error(`No number named ${key}`);
  const mark = inLoad(env, () => compute(env, metric, from, to, [...stack, key]));
  mark.name = accessibleName(mark);
  env.cache.set(cacheKey, mark);
  return mark;
}

function compute(env: Env, metric: LoadedMetric, from: string, to: string, stack: string[]): Mark {
  const tolerance = metric.tolerance ?? (metric.unit === "usd" ? 1 : 0);
  const approved = env.approvals.get(metric.key) === metric.definition && metric.definition.trim() !== "";
  const mark: Mark = {
    key: metric.key,
    label: metric.label,
    unit: metric.unit,
    from,
    to,
    status: "unchecked",
    problems: [],
    problemKinds: [],
    missing: [],
    inherited: [],
    inheritedOnly: false,
    value: undefined,
    gaps: [],
    typedIn: false,
    approved,
    definition: metric.definition,
    source: metric.source,
    tolerance,
    rules: [],
    uses: [],
    name: "",
  };
  const fail = (problem: string): Mark => {
    addProblem(mark, "error", problem);
    mark.status = "problem";
    return mark;
  };

  try {
    mark.value = readValue(env, metric.key, from, to);
  } catch (error) {
    return fail(`Reading this number failed: ${messageOf(error)}`);
  }
  if (mark.value !== undefined && !Number.isFinite(mark.value)) return fail("The page's number is not a number.");
  if (mark.value === undefined) {
    try {
      mark.typedIn = metric.typedIn?.(from, to) ?? false;
    } catch {
      mark.typedIn = false;
    }
    mark.reason = mark.typedIn ? "Typed in" : "No number for these dates";
    return mark;
  }

  const lookup = (other: string, f: string, t: string) => readValue(env, other, f, t);
  const yesterday = addDays(env.today, -1);
  const ruleTo = to < yesterday ? to : yesterday;
  for (const rule of ruleTo >= from ? metric.rules ?? [] : []) {
    const label = rule.label ?? "Rule";
    try {
      const problem = rule(from, ruleTo, lookup, metric.key, yesterday);
      mark.rules.push({ label, problem });
      if (problem) addProblem(mark, `rule:${label}`, problem);
    } catch (error) {
      const problem = `${label} could not run: ${messageOf(error)}`;
      mark.rules.push({ label, problem });
      addProblem(mark, "error", problem);
    }
  }

  try {
    mark.typedIn = metric.typedIn?.(from, to) ?? false;
  } catch (error) {
    addProblem(mark, "error", `Could not tell whether this number is typed in: ${messageOf(error)}`);
  }

  const inside = periods(env.totals, metric.key).filter(({ total }) => total.from >= from && total.to <= to);
  inside.sort((a, b) => a.total.from.localeCompare(b.total.from) || a.total.to.localeCompare(b.total.to));
  for (const { total, other } of inside) {
    mark.gaps.push(gapFor(mark, metric, total, other, tolerance));
    if (other && Math.abs(other.value - total.value) > tolerance + EPSILON) {
      const person = total.by === "person" ? total : other;
      const claude = total.by === "person" ? other : total;
      addProblem(
        mark,
        "disagree",
        `${person.name} says ${fmt(person.value, metric.unit)} and Claude says ${fmt(claude.value, metric.unit)} for ${rangeText(total)}.`,
      );
    }
  }

  inherit(env, metric, from, to, stack, mark);

  const off = mark.gaps.some((gap) => !gap.ok);
  const own = ownStatus(env, mark, from, to, inside.map(({ total }) => total), off);
  mark.status = mark.problems.length ? "problem" : own.status;
  mark.reason = own.reason;
  mark.through = mark.status === "matched" ? own.through : undefined;
  mergeUses(mark);
  mark.inheritedOnly = (mark.status === "problem" || mark.status === "off") && !mark.problems.length && !mark.gaps.some((gap) => !gap.ok);
  if (mark.status === "matched" && !approved) {
    mark.status = "unchecked";
    mark.reason = "Definition needs approval";
    mark.through = undefined;
  }
  if (mark.status !== "unchecked" && mark.status !== "matched") mark.reason = undefined;
  return mark;
}

function gapFor(mark: Mark, metric: LoadedMetric, total: Total, other: Total | undefined, tolerance: number): Gap {
  let page: number | undefined;
  try {
    page = metric.value(total.from, total.to);
  } catch (error) {
    addProblem(mark, "error", `Reading this number for ${rangeText(total)} failed: ${messageOf(error)}`);
  }
  const gap = page === undefined ? undefined : page - total.value;
  const ok = gap !== undefined && Math.abs(gap) <= tolerance + EPSILON;
  return { from: total.from, to: total.to, total: total.value, page, gap, ok, by: total.by, name: total.name, how: total.how, note: total.note, at: total.at, other };
}

function inherit(env: Env, metric: LoadedMetric, from: string, to: string, stack: string[], mark: Mark) {
  for (const used of metric.uses ?? []) {
    if (stack.includes(used)) {
      addProblem(mark, "error", `${metric.label} and ${used} use each other.`);
      continue;
    }
    if (!env.metrics.has(used)) {
      addProblem(mark, "error", `${metric.label} uses ${used}, which has no check.`);
      continue;
    }
    if (env.stopped.has(used)) {
      mark.uses.push({ key: used, label: env.metrics.get(used)!.label, status: "unchecked", stopped: true });
      continue;
    }
    const sub = markFor(env, used, from, to, stack);
    mark.uses.push({ key: used, label: sub.label, status: sub.status, through: sub.through });
  }
}

function mergeUses(mark: Mark) {
  for (const used of [...mark.uses].sort((a, b) => RANK[b.status] - RANK[a.status])) {
    if (used.status === "matched") continue;
    const word = used.stopped ? "is not being checked" : used.status === "problem" ? "has a problem" : used.status === "off" ? "is off" : "is not checked yet";
    mark.inherited.push(`${used.label} ${word}.`);
    mark.inheritedFrom ??= used.label;
    if (RANK[used.status] > RANK[mark.status]) {
      mark.status = worse(mark.status, used.status);
      mark.reason = used.status === "unchecked" ? `${used.label} ${word}` : undefined;
    }
  }
}

function ownStatus(env: Env, mark: Mark, from: string, to: string, totals: Total[], off: boolean): { status: Status; reason?: string; through?: string } {
  if (off) return { status: "off" };
  if (mark.typedIn) return { status: "unchecked", reason: "Typed in" };
  const months = finishedMonths(from, to, env.today);
  if (!months.length) return { status: "unchecked", reason: "Month not finished" };
  if (!totals.length && mark.uses.length) {
    const through = mark.uses.map((used) => used.through).filter((day): day is string => !!day).sort()[0];
    return { status: "matched", through };
  }
  const have = mergeSpans(totals.map(({ from: f, to: t }) => ({ from: f, to: t })));
  const missing = months.filter((month) => !covers(have, month));
  mark.missing = missing;
  if (!totals.length) return { status: "unchecked", reason: "No total yet" };
  if (missing.length) return { status: "unchecked", reason: `Only partly covered: ${coverageText(months, missing)}` };
  return { status: "matched", through: months[months.length - 1].to };
}

function coverageText(months: Span[], missing: Span[]): string {
  return `${missing.length} of ${plural(months.length, "finished month")} still without a total (${rangeText({ from: missing[0].from, to: missing[missing.length - 1].to })})`;
}
