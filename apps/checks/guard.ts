import type { Ctx } from "@ravel/types.ts";
import { testing } from "./env.ts";
import { messageOf } from "./format.ts";

export const REFUSED = "Only a signed-in team member can do this. Claude's own browser and agent runs cannot approve, type in totals, stop or restart a check, or change the switch.";

/** A signed-in member on their own device. Claude's browser and RAVEL_TOKEN callers have no member, and Claude's browser is marked as an agent. */
export const canEdit = (ctx: Pick<Ctx, "member" | "agent">): boolean => !!ctx.member && !ctx.agent;

export const personName = (ctx: Pick<Ctx, "member">): string => {
  const name = ctx.member?.name ?? "";
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** Runs the work for the signed-in person only. The name comes from the member and never from the form. A refusal or an error lands in the $ckError signal. */
export async function asMember(ctx: Ctx, work: (name: string) => void | Promise<void>): Promise<boolean> {
  ctx.signals.ckError = "";
  if (!ctx.owner || !canEdit(ctx)) {
    ctx.signals.ckError = REFUSED;
    return false;
  }
  try {
    await work(personName(ctx));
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
