import type { Ctx, Person } from "@ravel/types.ts";
import { addDays } from "@ravel/date.ts";
import { approveDefinition, loadChecks } from "./page.ts";
import type { Options } from "./env.ts";
import type { How, Loaded, Metric } from "./types.ts";

export const TODAY = "2026-12-17";
export const AT = Date.parse("2026-12-17T12:00:00Z");

export const member: Person = { id: "p1", email: "dana@example.com", name: "dana", member: true, admin: false, level: "build", tags: [] };

export type Caller = "member" | "outsider" | "agent" | "token" | "visitor";

/** `agent` is Claude's own browser and `token` a RAVEL_TOKEN caller: both are the owner with no person. */
export function ctxFor(who: Caller, props: Record<string, string> = {}, query: Record<string, string> = {}, signals: Record<string, unknown> = {}): Ctx {
  const person = who === "member" ? member : who === "outsider" ? { ...member, id: "p2", member: false } : null;
  return {
    name: "plugins/ghuinker/ravel-plugins/checks/panel", ref: "plugins/ghuinker/ravel-plugins/checks/panel", props, params: {}, path: "/", query: new URLSearchParams({ ...props, ...query }), signals,
    owner: who !== "visitor", agent: who === "agent", person, at: AT, client: "web",
  };
}

export const owner = ctxFor("member");

let counter = 0;
// why: every test file of a plugin shares one database
export const fresh = () => `t${++counter}x${crypto.randomUUID().slice(0, 8)}`;

export function daily(from: string, to: string, per = 10): Record<string, number> {
  const days: Record<string, number> = {};
  for (let day = from; day <= to; day = addDays(day, 1)) days[day] = per;
  return days;
}

export function series(days: Record<string, number>) {
  return (from: string, to: string) => {
    const hit = Object.entries(days).filter(([day]) => day >= from && day <= to);
    return hit.length ? hit.reduce((sum, [, value]) => sum + value, 0) : undefined;
  };
}

export function metric(app: string, name: string, extra: Partial<Metric> & { days?: Record<string, number> } = {}): Metric {
  const { days, ...rest } = extra;
  return {
    key: `${app}.${name}`,
    label: name,
    source: "the report",
    definition: `${name} as the report counts it`,
    unit: "count",
    value: series(days ?? daily("2026-01-01", "2026-12-16")),
    ...rest,
  };
}

export const opts = (...metrics: Metric[]): Options & { apps: Loaded[] } => ({ apps: [{ app: metrics[0].key.split(".")[0], metrics }], today: TODAY });

export async function approve(options: Options, ...keys: string[]) {
  const metrics = (options.apps ?? []).flatMap((app) => app.metrics);
  for (const key of keys) await approveDefinition(key, "Dana", metrics.find((m) => m.key === key)!.definition, options);
}

export const person = { by: "person", name: "Dana" } as const;
export const claude = { by: "claude" } as const;
export const total = (m: Metric, from: string, to: string, value: number, how: How = "report") => ({ metric: m.key, from, to, value, how });

export async function markOf(options: Options, m: Metric, from = "2026-01-01", to = "2026-12-16") {
  return (await loadChecks(owner, from, to, options)).mark(m.key)!;
}
