// Everything one resort's pages need, read from the tables once.
import { addDays } from "../../lib/time.ts";
import { BANDS, bandFt, daysBetween, hoursBetween, modelRows, packBetween, packSince, type Band, type DayRow, type HourRow, type ModelRow, type PackRow, type Resort } from "./db.ts";
import { daysUntil, upcomingTrips, type Trip as CalendarTrip } from "./trips.ts";
import { liftRows, chairHours, type LiftRow } from "./runs.ts";
import { baseline, lotsFor, type Fit, type Lot } from "./parking.ts";
import { bestDay, dayParts, depthGain, focusDay, hourAround, localDay, localHour, outlook, packNow, packVsLast, powderRating, seasonStart, snowArrival, totals, trips, type Arrival, type DayOutlook, type DayPart, type PackNow, type PackVsLast, type Rating, type Totals, type Trip } from "./stats.ts";

const HOURS_BACK = 72;
const HOURS_AHEAD = 72;
const FORECAST_DAYS = 10;
const OUTLOOK_DAYS = FORECAST_DAYS;
const WEEKEND = [6, 0];
const OUTLOOK_HOURS = 24 * OUTLOOK_DAYS + 24;

export type BandNow = { band: Band; feet: number; now: HourRow | null; next24: number };
export type Snapshot = {
  resort: Resort; today: string; nowHour: string; totals: Totals; days: DayRow[]; hours: HourRow[]; models: ModelRow[];
  pack: PackNow | null; packRows: PackRow[]; lastPackRows: PackRow[]; packLast: PackVsLast | null; depthDay: number | null; depthWeek: number | null; bands: BandNow[]; ready: boolean;
  rating: Rating; outlook: DayOutlook[]; best: DayOutlook | null; trips: Trip[]; weekend: Trip | null; arrival: Arrival | null;
  /** The ski day the card shows by the hour (today, or tomorrow in the evening), with its morning and afternoon; null shows the weekend. */
  focus: { day: string; tomorrow: boolean; outlook: DayOutlook; parts: DayPart[] } | null; here: boolean;
  nextTrip: CalendarTrip | null;
  lifts: LiftRow[]; chairs: { first: string; last: string } | null; lots: Lot[]; fit: Fit | null;
};

export function snapshot(resort: Resort, now = Date.now(), calendar: CalendarTrip[] = upcomingTrips(now)): Snapshot {
  const today = localDay(now, resort.tz);
  const edge = (hours: number) => hourAround(now, resort.tz, hours);
  const hours = hoursBetween(resort.id, "mid", edge(-HOURS_BACK), edge(HOURS_AHEAD + 1));
  const days = daysBetween(resort.id, seasonStart(today), addDays(today, FORECAST_DAYS - 1));
  const packRows = packSince(resort.id, seasonStart(today));
  const lastPackRows = packBetween(resort.id, addDays(seasonStart(today), -365), addDays(seasonStart(today), -1));
  const bands = BANDS.map((band): BandNow => {
    const rows = hoursBetween(resort.id, band, edge(0), edge(25));
    return { band, feet: bandFt(resort, band), now: rows[0] ?? null, next24: Math.round(rows.slice(1).reduce((total, row) => total + row.snow_in, 0) * 10) / 10 };
  });
  const outlookHours = hoursBetween(resort.id, "mid", edge(-24), edge(OUTLOOK_HOURS));
  const ahead = outlook(outlookHours, days, today, OUTLOOK_DAYS);
  const weekendTrips = trips(WEEKEND, ahead, today, OUTLOOK_DAYS);
  const computed = totals(hours, days, localHour(now, resort.tz), today, edge);
  const trip = calendar.find((entry) => entry.resort?.id === resort.id && entry.start <= today && today <= entry.end) ?? null;
  const skiDay = focusDay(today, localHour(now, resort.tz), WEEKEND, trip);
  const dayHours = skiDay ? hoursBetween(resort.id, "mid", `${skiDay.day}T00:00`, `${addDays(skiDay.day, 1)}T00:00`) : [];
  const dayOutlookNow = skiDay ? ahead.find((entry) => entry.day === skiDay.day) : undefined;
  const lifts = liftRows(resort.id);
  return {
    resort, today, nowHour: localHour(now, resort.tz), totals: computed, days, hours, models: modelRows(resort.id),
    pack: packNow(packRows), packRows, lastPackRows, packLast: packVsLast(packRows, lastPackRows), depthDay: depthGain(packRows, 1), depthWeek: depthGain(packRows, 7), bands, ready: resort.fetched_at > 0 && hours.length > 0,
    rating: powderRating(Math.max(computed.next24, computed.last24)), outlook: ahead, best: bestDay(ahead.slice(0, 7)), trips: weekendTrips, weekend: weekendTrips[0] ?? null,
    arrival: snowArrival(outlookHours, localHour(now, resort.tz)),
    focus: skiDay && dayOutlookNow ? { ...skiDay, outlook: dayOutlookNow, parts: dayParts(dayHours, skiDay.day) } : null, here: trip !== null,
    lifts, chairs: chairHours(lifts), lots: lotsFor(resort.id), fit: baseline(),
    nextTrip: calendar.find((entry) => entry.resort?.id === resort.id && daysUntil(entry, today) >= 0) ?? null,
  };
}
