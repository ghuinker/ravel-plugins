import type { Ctx } from "@ravel/types.ts";
import { testing } from "./env.ts";
import { messageOf } from "./format.ts";

export const REFUSED = "Only a signed-in team member can do this. Claude's own browser and agent runs cannot approve, type in totals or stop a check.";

/** A signed-in team member on their own device. Claude's browser and RAVEL_TOKEN callers have no person. */
export const canEdit = (ctx: Pick<Ctx, "person" | "agent">): boolean => !!ctx.person?.member && !ctx.agent;

export const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Runs the work for a signed-in member only. The name comes from the person, never from the form. A refusal or an error lands in the $ckError signal. */
export async function asMember(ctx: Ctx, work: (name: string) => void | Promise<void>): Promise<boolean> {
  ctx.signals.ckError = "";
  if (!ctx.owner || !canEdit(ctx)) {
    ctx.signals.ckError = REFUSED;
    return false;
  }
  try {
    await work(cap(ctx.person!.name || ctx.person!.email));
    return true;
  } catch (error) {
    ctx.signals.ckError = messageOf(error);
    return false;
  }
}

/** Re-renders every open page after a change, the way "touch .refresh" does. */
export function refreshPages() {
  if (testing.noRefresh) return;
  try {
    Deno.writeTextFileSync(".refresh", String(Date.now()));
  } catch (error) {
    console.error("checks: could not refresh pages:", error);
  }
}
