import { plugModules } from "../../lib/plugs.ts";
import { dateIn } from "../../lib/time.ts";
import { homeZone } from "@app/settings/api.ts";
import { allTotals, approvals, stoppedRows } from "./db.ts";
import type { Env } from "./status.ts";
import type { ChecksFile, Loaded, LoadedMetric } from "./types.ts";

export type Options = {
  /** Replaces the apps found through the `checks` plug; tests pass their own. */
  apps?: Loaded[];
  /** The site's date today as YYYY-MM-DD; defaults to now in the owner's home zone. */
  today?: string;
  /** Overrides the Settings switch; tests pass it. */
  enabled?: boolean;
  /** Hides the mark on a number that is not checked yet, so pages show only matches, differences and typed-in numbers. The Checks page still lists them. */
  quiet?: boolean;
};

/** Tests set `apps` here so actions and panels, which take no options, see them. */
export const testing: { apps?: Loaded[]; noRefresh?: boolean } = {};

export const siteToday = (at = Date.now()) => dateIn(at, homeZone());

export async function loadApps(opts: Options = {}): Promise<Loaded[]> {
  if (opts.apps ?? testing.apps) return (opts.apps ?? testing.apps)!;
  const found = await plugModules<ChecksFile>("checks");
  return found.map(({ app, mod }) => {
    let stored: string[] = [];
    try {
      stored = mod.stored?.() ?? [];
    } catch (error) {
      console.error(`apps/${app}/checks stored() failed:`, error);
    }
    return { app, metrics: mod.metrics ?? [], stored };
  });
}

export function makeEnv(apps: Loaded[], today: string): Env {
  const metrics = new Map<string, LoadedMetric>();
  for (const { app, metrics: list } of apps) {
    for (const metric of list) {
      if (metrics.has(metric.key)) console.error(`checks: ${metric.key} is listed twice; apps/${app} is skipped for it`);
      else metrics.set(metric.key, { ...metric, app });
    }
  }
  return { metrics, totals: allTotals(), approvals: approvals(), stopped: new Set(stoppedRows().map((row) => row.metric)), today, cache: new Map(), values: new Map() };
}
