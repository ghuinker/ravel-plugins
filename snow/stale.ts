import { job, jobName } from "@ravel/job.ts";

export const REFRESH_JOB = jobName(import.meta, "snow-refresh");
export const STALE_MS = 6 * 3_600_000;

/** Opening a snow page on data older than STALE_MS queues one refresh (a refresh already queued or running is reused). */
export async function refreshIfStale(fetchedAt: number, now = Date.now()): Promise<boolean> {
  if (fetchedAt <= 0 || now - fetchedAt < STALE_MS) return false;
  try {
    await job.start(REFRESH_JOB, undefined, { once: true });
  } catch {
    return false; // the job is switched off
  }
  return true;
}
