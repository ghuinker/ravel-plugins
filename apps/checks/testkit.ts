import type { Ctx } from "@ravel/types.ts";
import { addDays } from "../../lib/time.ts";
import { approveDefinition, type Loaded, type Metric, type Options, loadChecks } from "./api.ts";

export const TODAY = "2026-12-17";
export const owner = { owner: true, at: Date.parse("2026-12-17T12:00:00Z") };

let counter = 0;
export const fresh = () => `t${++counter}`;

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

export const opts = (...metrics: Metric[]): Options & { apps: Loaded[] } => ({ apps: [{ app: metrics[0].key.split(".")[0], metrics, stored: [] }], today: TODAY });

export async function approve(options: Options, ...keys: string[]) {
  const metrics = (options.apps ?? []).flatMap((app) => app.metrics);
  for (const key of keys) await approveDefinition(key, "Natalie", metrics.find((m) => m.key === key)!.definition, options);
}

export const person = { by: "person", name: "Natalie" } as const;
export const claude = { by: "claude" } as const;
export const total = (m: Metric, from: string, to: string, value: number, how: "list" | "report" | "query" = "report") => ({ metric: m.key, from, to, value, how });

export async function markOf(options: Options, m: Metric, from = "2026-01-01", to = "2026-12-16") {
  return (await loadChecks(owner, from, to, options)).mark(m.key)!;
}


export const member = { id: "m1", email: "natalie@example.com", name: "natalie", role: "owner" as const, sites: [] };

export function ctxFor(who: "member" | "agent" | "token" | "visitor", props: Record<string, string> = {}, query: Record<string, string> = {}, signals: Record<string, unknown> = {}): Ctx {
  return {
    name: "apps/checks/panel", ref: "apps/checks/panel", props, params: {}, path: "/", query: new URLSearchParams([...Object.entries(props), ...Object.entries(query)]), signals,
    owner: who !== "visitor", agent: who === "agent", member: who === "member" ? member : null, at: owner.at, client: "web",
  } as Ctx;
}

