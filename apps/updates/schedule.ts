import { hourIn } from "../../lib/time.ts";

const RUN_HOUR = 3;
const HOUR_MS = 3_600_000;
const SEARCH_HOURS = 48;

/** The next 3:00 in `zone` after `now`. Cron would use the server's UTC, so this follows daylight saving instead. */
export function nextRun(now: Date, zone: string): Date | null {
  const firstHour = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS + HOUR_MS;
  for (let i = 0; i < SEARCH_HOURS; i++) {
    const at = firstHour + i * HOUR_MS;
    if (hourIn(zone, at) === RUN_HOUR) return new Date(at);
  }
  return null;
}
