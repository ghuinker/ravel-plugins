import { action } from "@ravel/action.ts";
import { html, type Raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { approve, approveAll, fingerprint } from "./actions.ts";
import { approvals, stoppedRows } from "./db.ts";
import { loadApps } from "./env.ts";
import { canEdit } from "./guard.ts";
import type { Metric } from "./types.ts";
import { k, screen } from "@ravel/ui/base.ts";
import { button } from "@ravel/ui/controls.ts";
import { icon } from "@ravel/ui/icons.ts";

export const actions = { approve, approveAll };

/** More unapproved definitions than this get one button for all of them. */
const MANY = 3;

/** `spaces/main/apps/sales/checks-card` is the card about apps/sales. */
const appOf = (ref: string) => /([^/]+)\/checks-card$/.exec(ref)?.[1];

const RECENT = 60 * 60 * 1000;
const TAP = "inline-flex min-h-10 cursor-pointer items-center border-0 bg-transparent p-0";

const frame = (children: Raw) => screen({ kind: "desktop", inline: true, class: "!bg-transparent", children: html`<div data-ui="checks-card" class="flex max-w-[460px] flex-col gap-2" data-signals__ifmissing="{ckError: ''}">${children}</div>` });

const quiet = (text: string) => frame(html`<p class="m-0 ${k.small} ${k.mute}">${text}</p>`);

// why: the draft goes into the chat the card is in, so Claude keeps its context; the app only has ask()
const startReply = (ctx: Ctx) => ctx.client === "ios" ? "ravelChat.ask(el.dataset.ask)" : "ravelChat.setDraft(ravelChat.current, el.dataset.ask); ravelChat.reveal(ravelChat.current)";

function item(ctx: Ctx, metric: Metric, approved: boolean, edit: boolean, many: boolean): Raw {
  const reply = `About how "${metric.label}" is counted: that's not quite right. It should `;
  return html`<div class="flex flex-col gap-1 px-4 py-3">
    <div class="flex items-center justify-between gap-3">
      <span class="min-w-0 ${k.body} font-semibold">${metric.label}</span>
      ${approved ? html`<span class="inline-flex shrink-0 items-center gap-1 ${k.small} font-medium text-[var(--ui-good)]">${icon("tick", "", 14)}Approved</span>` : ""}
    </div>
    <p class="m-0 ${k.small} ${k.mute}">${metric.definition}</p>
    ${!approved && edit ? html`<div class="flex flex-wrap gap-2">
      <button type="button" class="${TAP}" data-on:click="ravel.haptic('success'); ${action(ctx, "approve", { key: metric.key, seen: fingerprint(metric.definition) })}">${button({ kind: many ? "outline" : "primary", label: "That's right", size: "sm" })}</button>
      <button type="button" class="${TAP}" data-ask="${reply}" data-on:click="ravel.haptic('tap'); ${startReply(ctx)}">${button({ kind: "outline", label: "Not quite", size: "sm" })}</button>
    </div>` : ""}
  </div>`;
}

/**
 * The card Claude shows in the chat with `ravel chat show spaces/main/apps/<app>/checks-card`, once a page's numbers are the
 * owner's own: each of that app's definitions still waiting for a person, and the ones approved in the last hour.
 */
export async function card(ctx: Ctx) {
  if (!ctx.owner) return html``;
  const stopped = new Set(stoppedRows().map((row) => row.metric));
  const saved = new Map(approvals().map((row) => [row.metric, row]));
  const app = appOf(ctx.ref);
  const metrics = (await loadApps()).filter((entry) => entry.app === app).flatMap((entry) => entry.metrics).filter((metric) => metric.definition.trim() && !stopped.has(metric.key));
  const shown = metrics.flatMap((metric) => {
    const approval = saved.get(metric.key);
    const approved = approval?.definition === metric.definition;
    return approved && ctx.at - approval!.at > RECENT ? [] : [{ metric, approved }];
  });
  if (!shown.length) return quiet(metrics.length ? "Every number's wording is approved." : "No numbers to check yet.");
  const edit = canEdit(ctx);
  const waiting = shown.filter((entry) => !entry.approved).map(({ metric }) => `${metric.key}:${fingerprint(metric.definition)}`);
  const many = edit && waiting.length > MANY;
  return frame(html`
    <p class="m-0 ${k.body} font-semibold">Is this how you count these?</p>
    ${many ? html`<div><button type="button" class="${TAP}" data-on:click="ravel.haptic('success'); ${action(ctx, "approveAll", { seen: waiting.join(",") })}">${button({ kind: "primary", label: "These are all right", size: "sm" })}</button></div>` : ""}
    <div class="${k.card} divide-y divide-[var(--ui-line)] overflow-hidden">${shown.map(({ metric, approved }) => item(ctx, metric, approved, edit, many))}</div>
    <p class="m-0 min-h-0 ${k.small} ${k.warn}" data-show="$ckError" data-text="$ckError" role="alert" style="display:none"></p>
  `);
}
