import { addDays } from "@ravel/date.ts";

const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;

/** Chats started in the 7 days ending now, and in the 7 days before. */
export function weekCounts(startedAts: string[], now = Date.now()) {
  const within = (from: number, to: number) => startedAts.filter((at) => Date.parse(at) > now - to * DAY_MS && Date.parse(at) <= now - from * DAY_MS).length;
  return { thisWeek: within(0, WEEK_DAYS), lastWeek: within(WEEK_DAYS, WEEK_DAYS * 2) };
}

/** Message counts per day for a heatmap: `weeks` columns of 7 days (Monday first) ending with this week. Days after today are null. */
export function heatGrid(daily: Record<string, number>, today: string, weeks = 12): (null | { day: string; count: number })[][] {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const first = addDays(today, -weekday - (weeks - 1) * 7);
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, row) => {
      const day = addDays(first, week * 7 + row);
      return day > today ? null : { day, count: daily[day] ?? 0 };
    }));
}

/** 0 for a quiet day, then 1 to 4 by how busy it is against the busiest. */
export const heatLevel = (count: number, max: number) => (count === 0 || max === 0 ? 0 : Math.max(1, Math.ceil((count / max) * 4)));