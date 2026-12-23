// Pulls the forecast, the season's snowfall and the measured snowpack for every resort (or one), and sends a powder alert when a big storm is coming.
import type { JobCtx } from "@ravel/types.ts";
import { canSendNow, send } from "@ravel/notifications.ts";
import { userZone } from "@ravel/settings.ts";
import { addDays, dateIn, daysApart, wallToInstant } from "@ravel/date.ts";
import { BANDS, getResort, hoursBetween, listResorts, markAlerted, markFetched, savePack, saveDays, saveHourly, saveModels, saveRuns, saveReport, type Resort } from "./db.ts";
import { fetchDays, fetchHourly, fetchModels, fetchPack, fetchReport, MAX_PAST_DAYS } from "./sources.ts";
import { hourAround, localDay, seasonStart, sumSnow } from "./stats.ts";
import { fetchFeed } from "./feeds.ts";
import { refreshPistes, saveRunList } from "./runs.ts";
import { settings } from "./settings.ts";
import { appFolder } from "@ravel/db.ts";
import { pluginPath } from "@ravel/plugins.ts";

const RUN_HOURS = [5, 12, 17];

export const schedule = (_last: Date | null, now: Date) => {
  const zone = userZone();
  const today = dateIn(now.getTime(), zone);
  const next = [today, addDays(today, 1)]
    .flatMap((date) => RUN_HOURS.map((hour) => wallToInstant(Date.parse(`${date}T00:00:00Z`) + hour * 3_600_000, zone)))
    .find((at) => at > now.getTime());
  return next ? new Date(next) : null;
};

const PAUSE_MS = 300;
const ALERT_WINDOW_HOURS = 24;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Each source runs on its own, so a station that is down doesn't stop the forecast. Returns the failures. */
export async function refreshResort(resort: Resort, now = Date.now()): Promise<string[]> {
  const failures: string[] = [];
  const attempt = async (what: string, work: () => Promise<void>) => {
    try { await work(); } catch (error) { failures.push(`${what}: ${(error as Error).message}`); }
  };
  const today = localDay(now, resort.tz);
  await attempt("hourly", async () => { for (const band of BANDS) saveHourly(resort.id, await fetchHourly(resort, band)); });
  await attempt("season", async () => saveDays(resort.id, await fetchDays(resort, Math.min(MAX_PAST_DAYS, daysApart(seasonStart(today), today)))));
  await attempt("models", async () => saveModels(resort.id, await fetchModels(resort)));
  if (resort.snotel) await attempt("snotel", async () => savePack(resort.id, await fetchPack(resort.snotel, seasonStart(today), today)));
  // Last season's whole curve, kept in the same table (its days fall before this season's start) to compare against.
  if (resort.snotel) await attempt("snotel last year", async () => {
    const thisStart = seasonStart(today);
    savePack(resort.id, await fetchPack(resort.snotel, addDays(thisStart, -365), addDays(thisStart, -1)));
  });
  await refreshRuns(resort);
  markFetched(resort.id, failures.join("; "));
  return failures;
}

/** Runs open is a bonus: a page that fails to load or parse clears the count and never counts as a failure. */
export async function refreshRuns(resort: Resort) {
  // The run lines are drawn even for a resort that doesn't say which runs are open (kept 30 days, so this is cheap).
  await refreshPistes(resort).catch((error) => console.error("pistes", resort.slug, error));
  if (!resort.status_url) return;
  try {
    // A resort's own JSON feed, when it has one, names every run; the page still gives the report (snow, base depth).
    const feed = await fetchFeed(resort.status_url).catch((error) => { console.error("feed", resort.slug, error); return null; });
    const page = await fetchReport(resort.status_url).catch((error) => { if (!feed) throw error; return null; });
    const runList = feed?.runList ?? page?.runList ?? [], liftList = feed?.liftList ?? page?.liftList ?? [];
    const report = {
      ...(page ?? { runs: null, lifts: null, baseIn: null, in24: null, in48: null, seasonIn: null }),
      ...(feed ? { runs: { open: runList.filter((run) => run.open).length, total: runList.length }, ...(liftList.length ? { lifts: { open: liftList.filter((lift) => lift.open).length, total: liftList.length } } : {}) } : {}),
    };
    delete (report as { runList?: unknown }).runList; delete (report as { liftList?: unknown }).liftList;
    saveRuns(resort.id, report.runs);
    // An empty list (a slow render or a failed load) keeps the last one.
    if (runList.length) saveRunList(resort.id, runList, liftList);
    saveReport(resort.id, report.runs || report.lifts || report.baseIn !== null || report.in24 !== null || report.seasonIn !== null ? report : null);
  } catch (error) {
    console.error("runs", resort.slug, error);
    saveRuns(resort.id, null);
    saveReport(resort.id, null);
  }
}

/** The inches expected at mid-mountain in the next day, from the stored hours. */
export const nextDaySnow = (resort: Resort, now = Date.now()) => {
  const from = hourAround(now, resort.tz, 1);
  const to = hourAround(now, resort.tz, ALERT_WINDOW_HOURS + 1);
  return sumSnow(hoursBetween(resort.id, "mid", from, to));
};

const POWDER = `${appFolder(import.meta)}.powder`;

/** One powder alert per resort per day, and only when the owner left alerts on for it. */
export async function alertIfPowder(resort: Resort, now = Date.now()): Promise<boolean> {
  const threshold = settings.get("powderInches");
  if (!threshold || !resort.alerts) return false;
  const today = localDay(now, resort.tz);
  if (resort.alerted_for >= addDays(today, -1)) return false;
  const inches = nextDaySnow(resort, now);
  if (inches < threshold) return false;
  // why: a blocked alert is dropped, not delayed (5am is in quiet hours), so only mark one that can go out
  if (!(await canSendNow(POWDER))) return false;
  await send(POWDER, { title: `${inches}" of snow coming to ${resort.name}`, body: "Expected at mid-mountain in the next 24 hours.", path: await pluginPath(import.meta, resort.slug) });
  markAlerted(resort.id, today);
  return true;
}

export default async function (ctx: JobCtx, args: { resort?: number } | null) {
  const resorts = args?.resort ? [getResort(args.resort)].filter((resort): resort is Resort => resort !== null) : listResorts();
  const problems: Record<string, string[]> = {};
  let alerts = 0;
  for (const [index, resort] of resorts.entries()) {
    if (ctx.signal.aborted) break;
    ctx.progress(index / resorts.length, `Updating ${resort.name}`);
    const failures = await refreshResort(resort);
    if (failures.length) problems[resort.name] = failures;
    if (await alertIfPowder(getResort(resort.id) ?? resort)) alerts++;
    await wait(PAUSE_MS);
  }
  return { resorts: resorts.length, alerts, problems };
}
