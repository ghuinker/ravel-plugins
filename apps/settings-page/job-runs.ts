import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { job, live } from "@ravel/job.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { group, row, sectionLabel } from "@ravel/ui/list.ts";
import { toggle as toggleMark } from "@ravel/ui/controls.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import { actionRow, backTo } from "./ui.ts";
import { listJobs } from "@app/settings/api.ts";
import { ago, jobState, nextText } from "./job-state.ts";
import { type Run, runView } from "./run-view.ts";
import { cancel, run, toggle } from "./job-state.ts";

const RUNS_SHOWN = 30;

export { cancel, run, toggle } from "./job-state.ts";

// The run list may leave out result and error; status has them.
async function loadRuns(name: string): Promise<Run[]> {
  const listed: Run[] = await job.runs(name, RUNS_SHOWN).catch(() => []);
  return Promise.all(listed.map(async (run) => ({ ...run, ...(await job.status(run.id).catch(() => null)) })));
}

export default async (ctx: Ctx) => {
  const name = ctx.params.job ?? "";
  const found = (await listJobs()).find((file) => file.name === name);
  if (!found) return html`<p class="${k.mute}">No such job.</p>`;
  const [runs, state] = await Promise.all([loadRuns(name), jobState(name)]);
  const description = found.description;
  const start = (apply: boolean) => `ravel.haptic('tap'); ${action(ctx, "run", { job: name, apply: apply ? 1 : 0 })}`;
  const can = state.enabled && !state.busy;
  const off = can ? "" : " disabled";
  const enabled = html`<button type="button" role="switch" aria-label="Enabled" aria-checked="${String(state.enabled)}" class="block w-full cursor-pointer border-0 bg-transparent p-0 text-left" data-on:click="ravel.haptic('select'); ${action(ctx, "toggle", { job: name, on: state.enabled ? 0 : 1 })}">${row({ title: "Enabled", trail: toggleMark(state.enabled) })}</button>`;
  return html`
    <section class="space-y-5 ask-item" ${live(ctx)}>${backTo("/settings/background")}
      <div class="px-1"><h1 class="ask-title ${k.title}">${name}</h1>${description ? html`<p class="mt-1 ${k.small} ${k.mute}">${description}</p>` : ""}</div>
      ${group([
        enabled,
        row({ title: "Next run", trail: nextText(state).replace(/^Next run /, "") }),
        row({ title: "Last run", trail: html`<span class="${state.last?.state === "failed" ? k.bad : ""}">${state.last ? `${ago(state.last.run_at)} · ${state.last.state}` : "Never"}</span>` }),
      ])}
      ${group([
        actionRow(`data-on:click="${start(true)}"${off}`, "Run now"),
        actionRow(`data-on:click="${start(false)}"${off}`, "Preview (changes nothing)"),
        actionRow(`data-on:click="ravel.haptic('tap'); ravelAsk(el, 'job', '${name}')"`, "Ask AI"),
      ])}
      <div>
        ${sectionLabel("Runs")}
        ${runs.length ? html`<div class="space-y-2">${runs.map((run) => runView(ctx, name, run))}</div>` : emptyCard({ title: "No runs yet", icon: "timer" })}
      </div>
    </section>`;
};

export const actions = { cancel, run, toggle };
