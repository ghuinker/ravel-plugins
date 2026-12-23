// What the site offers Snow through `plugs.snow`; the README has the same types and an example.
import { plugModules } from "@ravel/plugs.ts";

export type CalEvent = { uid: string; title: string; location: string; start: number; end: number; allDay: boolean };
export type SkiRoute = { t: number[]; lat: number[]; lon: number[]; ele: (number | null)[] };
export type SkiTrack = { href: string; day: string; gainM: number; distanceM: number; route: SkiRoute };
export type SnowPlug = {
  events?: (from: number, to: number) => CalEvent[];
  skiTracks?: (lat: number, lon: number, meters: number) => SkiTrack[];
};

const offered = (await plugModules<SnowPlug>("snow")).map(({ mod }) => mod);

export const calendarEvents = (from: number, to: number) =>
  offered.flatMap((mod) => mod.events?.(from, to) ?? []).sort((a, b) => a.start - b.start);

/** Newest day first. */
export const skiTracks = (lat: number, lon: number, meters: number) =>
  offered.flatMap((mod) => mod.skiTracks?.(lat, lon, meters) ?? []).sort((a, b) => b.day.localeCompare(a.day));
