// What the pages show, worked out from the stored rows. Pure, so tests can feed them rows.
import { addDays } from "../../lib/time.ts";
import type { DayRow, HourRow, PackRow } from "./db.ts";

const HOUR_MS = 3_600_000;
const round1 = (value: number) => Math.round(value * 10) / 10;

/** "YYYY-MM-DDTHH:00" in a zone, the shape of the stored hours. */
export function localHour(instant: number, tz: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(instant);
  const part = (type: string) => parts.find((entry) => entry.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:00`;
}
export const localDay = (instant: number, tz: string) => localHour(instant, tz).slice(0, 10);
/** The hour `hours` away from the one containing `instant`. */
export const hourAround = (instant: number, tz: string, hours: number) => localHour(instant + hours * HOUR_MS, tz);

export const sumSnow = (rows: { snow_in: number }[]) => round1(rows.reduce((total, row) => total + row.snow_in, 0));

/** The first day of the snow season (Oct 1) that `day` belongs to. */
export function seasonStart(day: string): string {
  const year = Number(day.slice(0, 4));
  return `${Number(day.slice(5, 7)) >= 10 ? year : year - 1}-10-01`;
}

export type Totals = { last24: number; last48: number; last7: number; season: number; next24: number; next48: number; next72: number; next5: number; next10: number };

/** Snowfall windows: hours for the 24h and 48h either side of now, days for the week and the season. */
export function totals(hours: HourRow[], days: DayRow[], nowHour: string, today: string, hourEdge: (hours: number) => string): Totals {
  const within = (from: number, to: number) => sumSnow(hours.filter((row) => row.time > hourEdge(from) && row.time <= hourEdge(to)));
  const daysFrom = (from: string, to: string) => sumSnow(days.filter((row) => row.day >= from && row.day <= to));
  return {
    last24: within(-24, 0), last48: within(-48, 0), next24: within(0, 24), next48: within(0, 48), next72: within(0, 72),
    last7: daysFrom(addDays(today, -6), today), season: daysFrom(seasonStart(today), today),
    next5: daysFrom(today, addDays(today, 4)), next10: daysFrom(today, addDays(today, 9)),
  };
}

export type PackNow = { day: string; depth: number | null; swe: number | null; median: number | null; percent: number | null };
/** The newest reading, and how the water in the pack compares with the median for the date. */
export function packNow(rows: PackRow[]): PackNow | null {
  const latest = [...rows].reverse().find((row) => row.swe_in !== null || row.depth_in !== null);
  if (!latest) return null;
  const percent = latest.swe_in !== null && latest.median_swe_in ? Math.round(latest.swe_in / latest.median_swe_in * 100) : null;
  return { day: latest.day, depth: latest.depth_in, swe: latest.swe_in, median: latest.median_swe_in, percent };
}

export type PackVsLast = { day: string; depth: number | null; lastDepth: number | null; swe: number | null; lastSwe: number | null };
/** This season's newest reading beside last year's reading on the same date (or the nearest earlier one). Null with nothing from last year. */
export function packVsLast(rows: PackRow[], lastRows: PackRow[]): PackVsLast | null {
  const latest = [...rows].reverse().find((row) => row.swe_in !== null || row.depth_in !== null);
  if (!latest) return null;
  const sameDay = addDays(latest.day, -365);
  const before = lastRows.filter((row) => row.day <= sameDay && (row.swe_in !== null || row.depth_in !== null));
  const last = before[before.length - 1];
  if (!last || daysApart(last.day, sameDay) > 7) return null;
  return { day: latest.day, depth: latest.depth_in, lastDepth: last.depth_in, swe: latest.swe_in, lastSwe: last.swe_in };
}
const daysApart = (a: string, b: string) => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000;

/** Snow depth gained over the last `days` readings: depth now minus the lowest depth in that stretch before it. Null with no depth. */
export function depthGain(rows: PackRow[], days: number): number | null {
  const depths = rows.filter((row) => row.depth_in !== null).slice(-(days + 1)).map((row) => row.depth_in as number);
  if (depths.length < 2) return null;
  return Math.max(0, round1(depths[depths.length - 1] - Math.min(...depths.slice(0, -1))));
}

/** The lowest, highest and mean of the models' totals for one day. */
export function spread(values: number[]): { min: number; max: number; mean: number } {
  if (!values.length) return { min: 0, max: 0, mean: 0 };
  return { min: Math.min(...values), max: Math.max(...values), mean: round1(values.reduce((total, value) => total + value, 0) / values.length) };
}

const WET = new Set([71, 73, 75, 77, 85, 86]);
const RAIN = new Set([51, 53, 55, 61, 63, 65, 80, 81, 82]);
/** A short word for an hour's weather code. */
export function sky(code: number | null, snow: number): string {
  if (code === null) return "";
  if (WET.has(code) || snow > 0) return "Snow";
  if (RAIN.has(code)) return "Rain";
  if (code === 0 || code === 1) return "Clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  return "Cloudy";
}

export type Rating = { level: 0 | 1 | 2 | 3 | 4; label: string; emoji: string };
const RATINGS: { from: number; rating: Rating }[] = [
  { from: 12, rating: { level: 4, label: "Deep day", emoji: "" } },
  { from: 8, rating: { level: 3, label: "Powder day", emoji: "" } },
  { from: 4, rating: { level: 2, label: "Fresh tracks", emoji: "" } },
  { from: 1, rating: { level: 1, label: "Dusting", emoji: "" } },
  { from: 0, rating: { level: 0, label: "Quiet", emoji: "" } },
];
/** How exciting a snowfall is, for the pill on a resort: inches in the next (or last) day. */
export const powderRating = (inches: number): Rating => RATINGS.find((entry) => inches >= entry.from)!.rating;

export type DayOutlook = { day: string; snow: number; hi: number | null; lo: number | null; gust: number; feels: number | null; label: string; emoji: string; rank: number };
const SKI_FROM = "T09:00";
const SKI_TO = "T16:00";
const DAYTIME_FROM = "T09:00";
const DAYTIME_TO = "T16:00";
const MIN_HOURS = 12;
const CLEAR_CODES = new Set([0, 1, 2]);
const CLEAR_SHARE = 0.6;
const POWDER_IN = 4;
const BLUEBIRD_AFTER_IN = 3;
const WINDY_GUST_MPH = 40;
const CALM_GUST_MPH = 30;

/** One day's skiing in a word: from its hours (mid-mountain) and the snow that fell the day before. Null when the hours don't cover the day. */
export function dayOutlook(hours: HourRow[], day: string, snowBefore: number): DayOutlook | null {
  const own = hours.filter((row) => row.time.startsWith(day));
  if (own.length < MIN_HOURS) return null;
  const snow = sumSnow(own);
  const temps = own.flatMap((row) => row.temp_f ?? []);
  const gust = Math.max(0, ...own.flatMap((row) => row.gust_mph ?? []));
  const daytime = own.filter((row) => row.time >= `${day}${DAYTIME_FROM}` && row.time <= `${day}${DAYTIME_TO}` && row.code !== null);
  const clear = daytime.length > 0 && daytime.filter((row) => CLEAR_CODES.has(row.code as number)).length / daytime.length >= CLEAR_SHARE;
  const skiing = own.filter((row) => row.time >= `${day}${SKI_FROM}` && row.time < `${day}${SKI_TO}`);
  const feels = feelsOf(skiing);
  const pick = (label: string, emoji: string, rank: number) => ({ day, snow, hi: temps.length ? Math.max(...temps) : null, lo: temps.length ? Math.min(...temps) : null, gust, feels, label, emoji, rank });
  if (snow >= POWDER_IN) return pick("Powder day", "", 4);
  if (clear && snowBefore >= BLUEBIRD_AFTER_IN && snow < 1 && gust < WINDY_GUST_MPH) return pick("Bluebird powder", "", 5);
  if (snow >= 1) return pick("Snowy", "", 3);
  if (gust >= WINDY_GUST_MPH) return pick("Windy", "", 1);
  if (clear && gust < CALM_GUST_MPH) return pick("Bluebird", "", 2);
  return pick("Cloudy", "", 1);
}

/** The outlook for each of `count` days from `today`; days the hours don't cover are left out. */
export function outlook(hours: HourRow[], days: DayRow[], today: string, count: number): DayOutlook[] {
  const fell = new Map(days.map((row) => [row.day, row.snow_in]));
  return Array.from({ length: count }, (_, index) => addDays(today, index))
    .flatMap((day) => dayOutlook(hours, day, fell.get(addDays(day, -1)) ?? 0) ?? []);
}

/** The best skiing in the list: the highest rank, then the most snow, then the earliest. Null when nothing beats a plain day. */
export function bestDay(list: DayOutlook[]): DayOutlook | null {
  const best = [...list].sort((a, b) => b.rank - a.rank || b.snow - a.snow || a.day.localeCompare(b.day))[0];
  return best && best.rank >= 2 ? best : null;
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKEND = [6, 0];
const NEAR_DAYS = 6;
export const DEFAULT_SKI_DAYS = [6, 0];
/** 0 = Sunday. */
export const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
export const weekdayName = (weekday: number) => WEEKDAY_NAMES[weekday];

/** The stored "6,0" as weekdays; anything unusable means weekends. */
export function parseSkiDays(text: string): number[] {
  const days = [...new Set(text.split(",").map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort((a, b) => a - b);
  return days.length ? days : DEFAULT_SKI_DAYS;
}

/** The next runs of consecutive ski days, from today on, looking `horizon` days ahead. A run that has already started (today is its Sunday) starts today. */
export function skiWindows(skiDays: number[], today: string, count: number, horizon: number): string[][] {
  const windows: string[][] = [];
  let current: string[] = [];
  for (let offset = 0; offset < horizon; offset++) {
    const day = addDays(today, offset);
    if (skiDays.includes(weekdayOf(day))) current.push(day);
    else if (current.length) { windows.push(current); current = []; }
  }
  if (current.length) windows.push(current);
  return windows.slice(0, count);
}

/** "This weekend", "Next weekend", "This Wed–Sun": what to call a run of ski days. */
export function windowLabel(days: string[], today: string): string {
  const near = Math.round((Date.parse(days[0]) - Date.parse(today)) / 86_400_000) <= NEAR_DAYS;
  const when = near ? "This" : "Next";
  if (days.every((day) => WEEKEND.includes(weekdayOf(day)))) return `${when} weekend`;
  const first = weekdayName(weekdayOf(days[0]));
  const last = weekdayName(weekdayOf(days[days.length - 1]));
  return `${when} ${days.length === 1 ? first : `${first}–${last}`}`;
}

export type Trip = { label: string; days: DayOutlook[]; snow: number; hi: number | null; lo: number | null; gust: number; feels: number | null; best: DayOutlook | null };

/** The ski days coming up, each with its snow, temperature range, wind and best day. Days the forecast doesn't cover are left out. */
export function trips(skiDays: number[], list: DayOutlook[], today: string, horizon: number, count = 2): Trip[] {
  return skiWindows(skiDays, today, count, horizon).flatMap((window) => {
    const days = window.flatMap((day) => list.find((entry) => entry.day === day) ?? []);
    if (!days.length) return [];
    const highs = days.flatMap((day) => day.hi ?? []);
    const lows = days.flatMap((day) => day.lo ?? []);
    return [{
      label: windowLabel(window, today), days, snow: sumSnow(days.map((day) => ({ snow_in: day.snow }))),
      hi: highs.length ? Math.max(...highs) : null, lo: lows.length ? Math.min(...lows) : null, gust: Math.max(...days.map((day) => day.gust)), feels: minOrNull(days.map((day) => day.feels)), best: bestDay(days),
    }];
  });
}

export type Arrival = { time: string; day: string; hourWord: string; inches: number };
const ARRIVE_MIN_IN = 0.3;
const ARRIVE_WINDOW_H = 6;
const STORM_WINDOW_H = 24;
/** "morning", "afternoon", "evening" or "overnight" for a stored "YYYY-MM-DDTHH:00". */
export function partOfDay(time: string): string {
  const hour = Number(time.slice(11, 13));
  return hour < 5 ? "overnight" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : hour < 21 ? "evening" : "overnight";
}
/** When the next real snow starts (at least 0.3″ within six hours) and how much falls in the day after that. Null when nothing is coming in the hours given. */
export function snowArrival(hours: HourRow[], nowHour: string): Arrival | null {
  const ahead = hours.filter((row) => row.time > nowHour);
  const index = ahead.findIndex((row, at) => row.snow_in > 0 && sumSnow(ahead.slice(at, at + ARRIVE_WINDOW_H)) >= ARRIVE_MIN_IN);
  if (index < 0) return null;
  const first = ahead[index];
  return { time: first.time, day: first.time.slice(0, 10), hourWord: partOfDay(first.time), inches: sumSnow(ahead.slice(index, index + STORM_WINDOW_H)) };
}

export type PackWord = { label: string; level: "good" | "ok" | "low" };
/** The snowpack in a phrase, from how much water it holds against the median for the date. */
export function packWord(percent: number | null): PackWord | null {
  if (percent === null) return null;
  if (percent >= 120) return { label: "Deep year", level: "good" };
  if (percent >= 90) return { label: "Healthy base", level: "good" };
  if (percent >= 60) return { label: "Building", level: "ok" };
  return { label: "Thin so far", level: "low" };
}

export type Cold = { feels: number; word: string; position: number };
const WIND_CHILL_MODERATE_MPH = 20;
const GAUGE_MIN_F = -10;
const GAUGE_MAX_F = 45;
const minOrNull = (values: (number | null)[]) => { const known = values.flatMap((value) => value ?? []); return known.length ? Math.min(...known) : null; };
/** Degrees knocked off by gusts: the page's rough wind chill. */
const chill = (gust: number) => (gust >= CALM_GUST_MPH ? 8 : gust >= WIND_CHILL_MODERATE_MPH ? 4 : 0);
/** How cold it feels over some hours: the lowest temperature less the wind chill of the strongest gust; null with no temperatures. */
export function feelsOf(hours: HourRow[]): number | null {
  const temps = hours.flatMap((row) => row.temp_f ?? []);
  if (!temps.length) return null;
  return Math.round(Math.min(...temps) - chill(Math.max(0, ...hours.flatMap((row) => row.gust_mph ?? []))));
}
/** A feels-like temperature as a word and a 0-1 spot on the gauge (0 = frigid). */
export function coldFromFeels(feels: number | null): Cold | null {
  if (feels === null) return null;
  const word = feels >= 35 ? "Mild" : feels >= 22 ? "Chilly" : feels >= 8 ? "Cold" : feels >= -2 ? "Very cold" : "Frigid";
  return { feels, word, position: gaugeSpot(feels) };
}
export const gaugeSpot = (feels: number) => Math.min(1, Math.max(0, (feels - GAUGE_MIN_F) / (GAUGE_MAX_F - GAUGE_MIN_F)));
/** How cold the stretch feels: the coldest low less wind chill, as a word and a 0-1 spot on the gauge (0 = frigid). */
export const coldGauge = (lo: number | null, gust: number): Cold | null => (lo === null ? null : coldFromFeels(Math.round(lo - chill(gust))));

/** "+3°", "−2°" or "±0°": how a day compares with the baseline outfit. */
export function vsBaseline(feels: number, baseline: number): string {
  const diff = Math.round(feels - baseline);
  return diff === 0 ? "±0°" : `${diff > 0 ? "+" : "−"}${Math.abs(diff)}°`;
}

export type DayPart = { name: string; span: string; lo: number | null; hi: number | null; gust: number; snow: number; sky: string; feels: number | null };
const PARTS = [{ name: "Morning", span: "9–12", from: 9, to: 12 }, { name: "Afternoon", span: "12–4", from: 12, to: 16 }];
/** A ski day split into morning and afternoon, from the day's hours (mid-mountain). */
export function dayParts(hours: HourRow[], day: string): DayPart[] {
  return PARTS.flatMap((part) => {
    const rows = hours.filter((row) => row.time.startsWith(day) && Number(row.time.slice(11, 13)) >= part.from && Number(row.time.slice(11, 13)) < part.to);
    if (!rows.length) return [];
    const temps = rows.flatMap((row) => row.temp_f ?? []);
    const snow = sumSnow(rows);
    const middle = rows[Math.floor(rows.length / 2)];
    return [{
      name: part.name, span: part.span, lo: temps.length ? Math.min(...temps) : null, hi: temps.length ? Math.max(...temps) : null,
      gust: Math.max(0, ...rows.flatMap((row) => row.gust_mph ?? [])), snow, sky: sky(middle.code, snow), feels: feelsOf(rows),
    }];
  });
}

const EVENING_HOUR = 17;
/**
 * Which day the card shows by the hour. On a ski day (a weekend day, or a day of a trip on the calendar) it is today until 5pm, then tomorrow when
 * tomorrow is a ski day too; otherwise null and the card shows the coming weekend.
 */
export function focusDay(today: string, nowHour: string, skiDays: number[], trip: { start: string; end: string } | null): { day: string; tomorrow: boolean } | null {
  const skiing = (day: string) => (trip !== null && day >= trip.start && day <= trip.end) || skiDays.includes(weekdayOf(day));
  if (!skiing(today)) return null;
  const tomorrow = addDays(today, 1);
  if (Number(nowHour.slice(11, 13)) >= EVENING_HOUR && skiing(tomorrow)) return { day: tomorrow, tomorrow: true };
  if (Number(nowHour.slice(11, 13)) >= EVENING_HOUR) return null;
  return { day: today, tomorrow: false };
}
