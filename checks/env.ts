import { plugModules } from "@ravel/plugs.ts";
import { dateIn } from "@ravel/date.ts";
import { homeZone } from "@ravel/settings.ts";
import { allTotals, approvals, stoppedRows } from "./db.ts";
import type { Env } from "./status.ts";
import type { ChecksFile, Loaded, LoadedMetric } from "./types.ts";

export type Options = {
  /** Replaces the apps found through the `checks` plug; tests pass their own. */
  apps?: Loaded[];
  /** The site's date today as YYYY-MM-DD; defaults to now in the owner's home zone. */
  today?: string;
};

/** Tests set these so actions and fragments, which take no options, see them. */
export const testing: { apps?: Loaded[]; noRefresh?: boolean } = {};

export const siteToday = (at = Date.now()) => dateIn(at, homeZone());

export async function loadApps(opts: Options = {}): Promise<Loaded[]> {
  const given = opts.apps ?? testing.apps;
  if (given) return given;
  const found = await plugModules<ChecksFile>("checks");
  return found.map(({ app, mod }) => ({ app, metrics: mod.metrics ?? [] }));
}

export async function findMetric(key: string, opts: Options = {}) {
  const metric = (await loadApps(opts)).flatMap((app) => app.metrics).find((m) => m.key === key);
  if (!metric) throw new Error(`No number named ${key}`);
  return metric;
}

export function makeEnv(apps: Loaded[], today: string): Env {
  const metrics = new Map<string, LoadedMetric>();
  for (const { app, metrics: list } of apps) {
    for (const metric of list) {
      if (metrics.has(metric.key)) console.error(`checks: ${metric.key} is listed twice; apps/${app} is skipped for it`);
      else metrics.set(metric.key, { ...metric, app });
    }
  }
  const approved = new Map(approvals().map((row) => [row.metric, row.definition]));
  return { metrics, totals: allTotals(), approvals: approved, stopped: new Set(stoppedRows().map((row) => row.metric)), today, cache: new Map(), values: new Map() };
}
