// Ski trips from the owner's calendar: events whose title or place names a followed resort (or one of its nicknames, "WP") become trips, and nearby events at the same resort are one trip.
import { db } from "@ravel/db.ts";
import { userZone } from "@app/settings/api.ts";
import { addDays, dateIn } from "../../lib/time.ts";
import { listResorts, type Resort } from "./db.ts";

export type CalEvent = { uid: string; title: string; location: string; start: number; end: number; allDay: boolean };
// The calendar app is optional: without it there are no trips.
const calendar = await import(new URL("../calendar/db.ts", import.meta.url).href).catch(() => null) as { eventsBetween(from: number, to: number): CalEvent[] } | null;

// An event the owner pointed at another resort (or away from a wrong guess), by calendar uid; it survives each calendar sync.
db.exec(`CREATE TABLE IF NOT EXISTS snow_trip_pins (uid TEXT PRIMARY KEY, resort_id INTEGER NOT NULL)`);
export const pinTrip = (uid: string, resortId: number) => void db.prepare("INSERT OR REPLACE INTO snow_trip_pins (uid, resort_id) VALUES (?, ?)").run(uid, resortId);
const pinnedTo = (uid: string) => (db.prepare("SELECT resort_id FROM snow_trip_pins WHERE uid = ?").get(uid) as { resort_id: number } | undefined)?.resort_id;

export type Trip = { resort: Resort | null; title: string; start: string; end: string; uids: string[] };
const SKI_WORDS = /\b(ski|skiing|snowboard|snowboarding|slopes)\b/i;
const MERGE_GAP_DAYS = 2;
const LOOKAHEAD_DAYS = 200;

const words = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** The followed resort an event names: its name or any nickname, as whole words. */
export function resortFor(text: string, resorts: Pick<Resort, "id" | "name" | "aliases">[]): number | null {
  const haystack = words(text);
  const hit = resorts.find((resort) => [resort.name, ...resort.aliases.split(",")].map((name) => name.trim()).filter(Boolean).some((name) => haystack.includes(words(name))));
  return hit?.id ?? null;
}

/** First and last day (YYYY-MM-DD) of an event; all-day events are dates, and their end is exclusive. */
export function eventDays(event: Pick<CalEvent, "start" | "end" | "allDay">, zone: string): { start: string; end: string } {
  const start = dateIn(event.start, event.allDay ? "UTC" : zone);
  const end = dateIn(Math.max(event.start, event.end - 1), event.allDay ? "UTC" : zone);
  return { start, end: end < start ? start : end };
}

/** Events become trips: same resort and within two days of each other is one trip. Pure, so tests can feed it events. */
export function buildTrips(events: CalEvent[], resorts: Resort[], zone: string, pinned: (uid: string) => number | undefined = () => undefined): Trip[] {
  const found = events.flatMap((event) => {
    const resortId = pinned(event.uid) ?? resortFor(`${event.title} ${event.location}`, resorts);
    if (resortId === null && !SKI_WORDS.test(event.title)) return [];
    return [{ event, resort: resorts.find((resort) => resort.id === resortId) ?? null, ...eventDays(event, zone) }];
  }).sort((a, b) => a.start.localeCompare(b.start));
  const trips: Trip[] = [];
  for (const entry of found) {
    const last = trips[trips.length - 1];
    if (last && entry.resort && last.resort?.id === entry.resort.id && entry.start <= addDays(last.end, MERGE_GAP_DAYS)) {
      if (entry.end > last.end) last.end = entry.end;
      last.uids.push(entry.event.uid);
      continue;
    }
    trips.push({ resort: entry.resort, title: entry.event.title, start: entry.start, end: entry.end, uids: [entry.event.uid] });
  }
  return trips;
}

/** Trips from today (or still under way) onward, soonest first. */
export function upcomingTrips(now = Date.now()): Trip[] {
  const zone = userZone();
  const today = dateIn(now, zone);
  if (!calendar) return [];
  const events = calendar.eventsBetween(now - 3 * 86_400_000, now + LOOKAHEAD_DAYS * 86_400_000);
  return buildTrips(events, listResorts(), zone, pinnedTo).filter((trip) => trip.end >= today);
}

/** The days to the trip's first day (0 = today; negative once it has started). */
export const daysUntil = (trip: Trip, today: string) => Math.round((Date.parse(`${trip.start}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
