import { action } from "@ravel/action.ts";
import { html, raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { badge, button } from "@ravel/ui/controls.ts";
import { renderMarkdown } from "@ravel/ui/rich_markdown.ts";
import { userZone } from "@app/settings/api.ts";

export const ACTIVE = ["queued", "running"];

// deno-lint-ignore no-explicit-any
export type Run = any;

// Opens a new chat tab with the prompt pointing at this run's report, so a follow-up can start from it.
function replyAction(jobName: string, run: Run) {
  const id = Number(run.id);
  const reference = `[Report: ${jobName} #${id}] `;
  return `ravelChat.ask(${JSON.stringify(reference)})`;
}

const tone = (state: string) => (state === "failed" ? "bad" : ACTIVE.includes(state) ? "info" : state === "done" || state === "completed" ? "good" : "neutral");

export function runView(ctx: Ctx, jobName: string, run: Run) {
  const active = ACTIVE.includes(run.state);
  const text = run.error || (typeof run.result === "string" ? run.result : run.result ? JSON.stringify(run.result, null, 2) : "");
  return html`
    <div class="${k.card} space-y-2 p-4 ${k.small}">
      <div class="flex items-center justify-between gap-2">
        ${badge({ label: run.state, tone: tone(run.state), size: "sm", caps: true })}
        <span class="${k.mute}">${run.run_at ? new Date(run.run_at).toLocaleString("en-US", { timeZone: userZone() }) : ""}</span>
      </div>
      ${run.message ? html`<div class="${k.mute}">${run.message}</div>` : ""}
      ${active ? html`<button type="button" data-on:click="${action(ctx, "cancel", { id: run.id })}" class="cursor-pointer border-0 bg-transparent p-0">${button({ kind: "outline", size: "sm", label: "Stop" })}</button>` : ""}
      ${text ? html`<details data-ignore-morph><summary class="cursor-pointer ${k.accent}">Report</summary><div class="rui-md mt-2">${raw(renderMarkdown(text))}</div><button type="button" data-on:click="${replyAction(jobName, run)}" class="mt-3 cursor-pointer border-0 bg-transparent p-0">${button({ kind: "outline", size: "sm", label: "Reply" })}</button></details>` : ""}
    </div>`;
}
