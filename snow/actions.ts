import { argNumber, argText } from "@ravel/action.ts";
import { job } from "@ravel/job.ts";
import type { Ctx } from "@ravel/types.ts";
import { getResort, removeResort, setAlerts } from "./db.ts";
import { REFRESH_JOB } from "./stale.ts";
import { pinTrip, upcomingTrips } from "./trips.ts";

/** Starts a refresh for everything, or for one resort; does nothing while one is already queued or running. */
export async function refresh(ctx: Ctx) {
  const id = argNumber(ctx, "id");
  await job.start(REFRESH_JOB, id ? { resort: id } : null, { once: true });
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
  if (!resort || !uid) return;
  // why: a trip can be several calendar events, and moving only one would split it
  const trip = upcomingTrips(ctx.at).find((found) => found.uids.includes(uid));
  for (const each of trip?.uids ?? [uid]) pinTrip(each, resort.id);
}
