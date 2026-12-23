import { job, jobName } from "@ravel/job.ts";

const SWEEP = jobName(import.meta, "tag-sweep");

const DELAY_MS = 60_000; // lets a burst of edits settle into one sweep

export async function queueSweep(delayMs = DELAY_MS) {
  try {
    const at = new Date(Date.now() + delayMs);
    const [latest] = await job.runs(SWEEP, 1);
    if (latest?.state === "queued") {
      if (new Date(latest.run_at) <= at) return;
      await job.cancel(latest.id); // a later sweep is waiting, but this one is wanted sooner
    }
    await job.start(SWEEP, {}, { at });
  } catch (error) {
    console.error("tag sweep not queued:", error);
  }
}
