// Where the numbers come from: Open-Meteo (free forecasts by elevation, several models) and the USDA's SNOTEL stations (measured snowpack).
// The parse functions take the JSON as it arrives so tests can feed them samples.
import { browser } from "@ravel/browser.ts";
import { parseLiftList, parseRunList, type RunStatus } from "./runs.ts";
import type { Band, DayRow, HourRow, ModelRow, PackRow, Resort } from "./db.ts";
import { BANDS, bandFt } from "./db.ts";

const FEET_PER_METER = 3.28084;
const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";
const SNOTEL = "https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1";
export const FORECAST_DAYS = 10;
export const HOURLY_PAST_DAYS = 3;
/** Open-Meteo only reaches this far back. */
export const MAX_PAST_DAYS = 92;
export const MODELS: { id: string; label: string }[] = [
  { id: "gfs_seamless", label: "GFS" },
  { id: "ecmwf_ifs025", label: "ECMWF" },
  { id: "icon_seamless", label: "ICON" },
  { id: "gem_seamless", label: "GEM" },
];

/** Jobs fetch directly. */
async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}

type Columns = Record<string, (number | null)[] | string[]>;
const meters = (feet: number) => Math.round(feet / FEET_PER_METER);
const nonNegative = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value * 100) / 100) : 0);
const orNull = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

const placeQuery = (resort: Pick<Resort, "lat" | "lon" | "tz">, feet: number) =>
  `latitude=${resort.lat}&longitude=${resort.lon}&elevation=${meters(feet)}&timezone=${encodeURIComponent(resort.tz)}&precipitation_unit=inch`;

export function parseHourly(json: { hourly?: Columns }, band: Band): HourRow[] {
  const hourly = json.hourly;
  if (!hourly?.time) return [];
  const at = (name: string, index: number) => orNull((hourly[name] as (number | null)[] | undefined)?.[index]);
  return (hourly.time as string[]).map((time, index) => ({
    band, time, snow_in: nonNegative(at("snowfall", index)), temp_f: at("temperature_2m", index), wind_mph: at("wind_speed_10m", index),
    gust_mph: at("wind_gusts_10m", index), freeze_ft: at("freezing_level_height", index), pop: at("precipitation_probability", index), code: at("weather_code", index),
  }));
}

export async function fetchHourly(resort: Resort, band: Band): Promise<HourRow[]> {
  const vars = "snowfall,temperature_2m,wind_speed_10m,wind_gusts_10m,freezing_level_height,precipitation_probability,weather_code";
  const url = `${OPEN_METEO}?${placeQuery(resort, bandFt(resort, band))}&hourly=${vars}&temperature_unit=fahrenheit&wind_speed_unit=mph&forecast_days=${FORECAST_DAYS}&past_days=${HOURLY_PAST_DAYS}`;
  return parseHourly(await getJson(url) as { hourly?: Columns }, band);
}

export function parseDays(json: { daily?: Columns }, column = "snowfall_sum"): DayRow[] {
  const daily = json.daily;
  const values = daily?.[column] as (number | null)[] | undefined;
  if (!daily?.time || !values) return [];
  return (daily.time as string[]).flatMap((day, index) => values[index] === null || values[index] === undefined ? [] : [{ day, snow_in: nonNegative(values[index]) }]);
}

/** Mid-mountain daily snowfall: the season so far, plus the forecast days. */
export async function fetchDays(resort: Resort, pastDays: number): Promise<DayRow[]> {
  const past = Math.max(0, Math.min(MAX_PAST_DAYS, pastDays));
  const url = `${OPEN_METEO}?${placeQuery(resort, bandFt(resort, "mid"))}&daily=snowfall_sum&forecast_days=${FORECAST_DAYS}&past_days=${past}`;
  return parseDays(await getJson(url) as { daily?: Columns });
}

export function parseModels(json: { daily?: Columns }): ModelRow[] {
  return MODELS.flatMap(({ id }) => parseDays(json, `snowfall_sum_${id}`).map((row) => ({ ...row, model: id })));
}

export async function fetchModels(resort: Resort): Promise<ModelRow[]> {
  const url = `${OPEN_METEO}?${placeQuery(resort, bandFt(resort, "mid"))}&daily=snowfall_sum&models=${MODELS.map((model) => model.id).join(",")}&forecast_days=${FORECAST_DAYS}`;
  return parseModels(await getJson(url) as { daily?: Columns });
}

type SnotelValue = { date: string; value?: number | null; median?: number | null };
type SnotelResponse = { data?: { stationElement: { elementCode: string }; values?: SnotelValue[] }[] }[];

export function parsePack(json: SnotelResponse): PackRow[] {
  const days = new Map<string, PackRow>();
  const row = (day: string) => days.get(day) ?? days.set(day, { day, depth_in: null, swe_in: null, median_swe_in: null }).get(day)!;
  for (const element of json[0]?.data ?? []) {
    for (const entry of element.values ?? []) {
      const target = row(entry.date.slice(0, 10));
      if (element.stationElement.elementCode === "SNWD") target.depth_in = orNull(entry.value);
      if (element.stationElement.elementCode === "WTEQ") { target.swe_in = orNull(entry.value); target.median_swe_in = orNull(entry.median); }
    }
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export async function fetchPack(triplet: string, from: string, to: string): Promise<PackRow[]> {
  const url = `${SNOTEL}/data?stationTriplets=${encodeURIComponent(triplet)}&elements=WTEQ,SNWD&duration=DAILY&beginDate=${from}&endDate=${to}&centralTendencyType=MEDIAN`;
  return parsePack(await getJson(url) as SnotelResponse);
}

export type RunsOpen = { open: number; total: number };

const COUNT = "(\\d[\\d,]*)";
const number = (text: string) => Number(text.replaceAll(",", ""));

/** Reads "5 / 171 OPEN TRAILS" (Winter Park, Copper Mountain: the numbers come first) or "TRAILS OPEN 0 of 318" (Big Sky) from a status page's text. */
export function parseRunsOpen(text: string): RunsOpen | null {
  const before = new RegExp(`${COUNT}\\s*/\\s*${COUNT}\\s*OPEN TRAILS`, "i").exec(text);
  const after = new RegExp(`TRAILS OPEN\\s*${COUNT}\\s*of\\s*${COUNT}`, "i").exec(text);
  const found = before ?? after;
  if (!found) return null;
  const open = number(found[1]);
  const total = number(found[2]);
  return total > 0 && open <= total ? { open, total } : null;
}

/** What the resort itself reports; each field is null when its page doesn't say. Inches are the resort's own measurements. */
export type ResortReport = {
  runs: RunsOpen | null; lifts: RunsOpen | null;
  baseIn: number | null; in24: number | null; in48: number | null; seasonIn: number | null;
};

const inchesAfter = (text: string, label: RegExp) => {
  const found = new RegExp(`${label.source}\\s*:?\\s*(\\d[\\d.]*)\\s*["″”]`, "i").exec(text);
  return found ? Number(found[1]) : null;
};

/** Lifts read like runs: "5 / 24 OPEN LIFTS" (Winter Park, Copper) or "LIFTS OPEN 0 of 40" (Big Sky). */
export function parseLifts(text: string): RunsOpen | null {
  const found = new RegExp(`${COUNT}\\s*/\\s*${COUNT}\\s*OPEN LIFTS`, "i").exec(text) ?? new RegExp(`LIFTS OPEN\\s*${COUNT}\\s*of\\s*${COUNT}`, "i").exec(text);
  if (!found) return null;
  const open = number(found[1]);
  const total = number(found[2]);
  return total > 0 && open <= total ? { open, total } : null;
}

/**
 * Winter Park: "Season Total: 18"", "Last 24 Hour: 0"", "Last 48 Hour: 3"" and a base depth as a bare number above "IN CM BASE".
 * Copper: "Base-Depth 18"", "24 Hour 0"", "Total 13"". Big Sky: "4" Snow 24 Hrs." only.
 */
export function parseReport(text: string): ResortReport {
  const winterBase = /(\d+)\s*IN\s*CM\s*BASE/i.exec(text);
  const bigSky24 = /(\d+)["″”]\s*Snow 24 Hrs/i.exec(text);
  return {
    runs: parseRunsOpen(text),
    lifts: parseLifts(text),
    baseIn: winterBase ? Number(winterBase[1]) : inchesAfter(text, /Base-Depth/),
    in24: inchesAfter(text, /(?:Last )?24 Hour/) ?? (bigSky24 ? Number(bigSky24[1]) : null),
    in48: inchesAfter(text, /Last 48 Hour/),
    seasonIn: inchesAfter(text, /Season Total/) ?? inchesAfter(text, /\bTotal/),
  };
}

const RENDER_WAIT_MS = 8000;

/** Loads the resort's status page in the browser and reads what it reports. */
export async function fetchReport(url: string): Promise<ResortReport & { runList: RunStatus[]; liftList: RunStatus[] }> {
  // Some pages (Steamboat's) never fire `load` because of trackers, so first wait for the trail count itself; the fixed wait is the fallback.
  const page = await browser.page(url, { waitFor: "text=/OPEN TRAILS|TRAILS OPEN/i" }).catch(() => browser.page(url, { waitMs: RENDER_WAIT_MS }));
  return { ...parseReport(page.text), runList: parseRunList(page.text), liftList: parseLiftList(page.text) } as ResortReport & { runList: RunStatus[]; liftList: RunStatus[] };
}

export { BANDS };
