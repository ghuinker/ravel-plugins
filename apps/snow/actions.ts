import { argNumber, argText } from "@ravel/action.ts";
import { job } from "@ravel/job.ts";
import type { Ctx } from "@ravel/types.ts";
import { getResort, removeResort, setAlerts } from "./db.ts";
import { pinTrip } from "./trips.ts";

const JOB = "snow-refresh";

/** Starts a refresh for everything, or for one resort; does nothing while one is already queued or running. */
export async function refresh(ctx: Ctx) {
  const id = argNumber(ctx, "id");
  await job.start(JOB, id ? { resort: id } : null, { once: true });
}

export function alerts(ctx: Ctx) {
  const resort = getResort(argNumber(ctx, "id"));
  if (resort) setAlerts(resort.id, argText(ctx, "on") === "1");
}

export function remove(ctx: Ctx) {
  const resort = getResort(argNumber(ctx, "id"));
  if (resort) removeResort(resort.id);
}

/** Points a calendar event at a resort (or away from a wrong guess); it stays that way through every calendar sync. */
export function pin(ctx: Ctx) {
  const resort = getResort(argNumber(ctx, "id"));
  const uid = argText(ctx, "uid");
  if (resort && uid) pinTrip(uid, resort.id);
}
