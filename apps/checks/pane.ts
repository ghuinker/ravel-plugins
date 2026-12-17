import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { group, row } from "@ravel/ui/list.ts";
import { actions } from "./actions.ts";
import { checksOn } from "./enabled.ts";
import { canEdit } from "./guard.ts";

export { actions };

const TRACK = "flex h-[28px] w-[46px] shrink-0 cursor-pointer items-center rounded-full border-0 p-[2px] data-[checked]:justify-end data-[checked]:bg-[var(--ui-good)]";

/** The Checks section of Settings. Turning checks off or on is for a signed-in member. */
export default function Pane(ctx: Ctx) {
  if (!ctx.owner) return html``;
  const on = checksOn();
  const edit = canEdit(ctx);
  const track = html`<button type="button" role="switch" aria-checked="${on}" aria-label="Show checks on my pages" ${on ? "data-checked" : ""} ${edit ? "" : "disabled"} class="${TRACK} ${on ? "" : "bg-[var(--ui-edge)]"} disabled:cursor-not-allowed disabled:opacity-50" data-on:click="ravel.haptic('select'); ${action(ctx, "setShow", { on: on ? "0" : "1" })}"><span class="size-[24px] rounded-full bg-white shadow-sm"></span></button>`;
  return html`<div data-ui="checks-settings" class="flex flex-col gap-3" data-signals__ifmissing="{ckError: ''}">
    ${group([row({ title: "Show checks on my pages", children: html`<p class="m-0 pb-3 pr-3 ${k.small} ${k.mute}">${on ? "Marks show beside the numbers that have a check." : "Pages look as they did before Checks. The Checks page says checks are off."}</p>`, trail: track })])}
    <p class="m-0 min-h-0 ${k.small} ${k.warn}" data-show="$ckError" data-text="$ckError" role="alert"></p>
    <p class="m-0 ${k.small} ${k.mute}">Turning checks off keeps your saved totals and approvals. Totals your Claude sends while checks are off are still saved.${edit ? "" : " Only a signed-in team member can change this."}</p>
  </div>`;
}
