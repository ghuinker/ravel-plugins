import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { live } from "@ravel/job.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { icon } from "@ravel/ui/icons.ts";
import { sectionLabel } from "@ravel/ui/list.ts";
import { swipeList, swipeRow } from "@ravel/ui/swipe.ts";
import { toggle as toggleMark } from "@ravel/ui/controls.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import { listJobs } from "@app/settings/api.ts";
import { ago, type JobState, jobState, nextText, soon } from "./job-state.ts";
import { cancel, run, toggle } from "./job-state.ts";

export { cancel, run, toggle } from "./job-state.ts";

// What each job is for, so 20-odd rows read as a few short lists. A job not listed lands in Other.
const GROUPS: [string, string[]][] = [
  ["Sync", ["sync-calendar", "sync-workouts", "since-sync", "git-sync"]],
  ["Sorting and tags", ["tag-sweep", "tag-suggest", "tag-rank", "tasks-sort", "planit-sort"]],
  ["Planit", ["planit-discover", "planit-help", "planit-explore"]],
  ["Reminders", ["planit-nudge", "habits-nudge"]],
  ["Assistant and chats", ["assistant-brief", "patterns-learn", "memory-change", "daily-picks", "since-sort", "chat-summaries"]],
  ["Housekeeping", ["cleanup", "plugin-update", "theme-schedule"]],
];

const failed = (state: JobState) => state.last?.state === "failed";

/** One short line: when it last ran (or failed), then when it runs next; "Running now" or "Disabled" replace it. */
function statusLine(state: JobState) {
  if (!state.enabled) return "Disabled";
  if (state.active && !state.later) return nextText(state);
  const ran = state.last ? `${failed(state) ? "Failed" : "Ran"} ${ago(state.last.run_at)}` : "Never run";
  return state.later && state.active ? `${ran} · next ${soon(state.active.run_at)}` : ran;
}

function jobRow(ctx: Ctx, file: { name: string }, state: JobState) {
  const start = (apply: boolean) => `ravel.haptic('tap'); ${action(ctx, "run", { job: file.name, apply: apply ? 1 : 0 })}`;
  const can = state.enabled && !state.busy;
  const bad = failed(state) && state.enabled;
  return swipeRow({
    key: `job-${file.name}`,
    actions: can ? [
      { label: "Run now", icon: "play", run: start(true) },
      { label: "Preview", icon: "eye", run: start(false), swipe: false },
    ] : [],
    ask: { kind: "job", id: file.name },
    content: html`<div class="flex min-h-[var(--ui-row)] items-center gap-3 py-2 ${k.gutter}">
      <a href="/settings/background/${file.name}" data-on:click="ravel.haptic('tap')" class="flex min-w-0 flex-1 flex-col no-underline">
        <span class="ask-title truncate ${k.body} font-medium ${state.enabled ? k.ink : k.mute}">${file.name}</span>
        <span class="flex items-center gap-1 ${k.small} ${bad ? k.bad : k.mute}">${bad ? icon("warning", "", 14) : ""}<span class="truncate">${statusLine(state)}</span></span>
      </a>
      <button type="button" role="switch" aria-label="${file.name} enabled" aria-checked="${String(state.enabled)}" class="cursor-pointer border-0 bg-transparent p-0"
        data-on:click="ravel.haptic('select'); ${action(ctx, "toggle", { job: file.name, on: state.enabled ? 0 : 1 })}">${toggleMark(state.enabled)}</button>
    </div>`,
  });
}

export default async (ctx: Ctx) => {
  const files = await listJobs();
  const states = new Map(await Promise.all(files.map(async (file) => [file.name, await jobState(file.name)] as const)));
  const byName = new Map(files.map((file) => [file.name, file]));
  const placed = new Set(GROUPS.flatMap(([, names]) => names));
  const groups = [...GROUPS, ["Other", files.map((file) => file.name).filter((name) => !placed.has(name))] as [string, string[]]]
    .map(([title, names]) => [title, names.filter((name) => byName.has(name))] as const)
    .filter(([, names]) => names.length);

  const all = [...states.values()];
  const running = all.filter((state) => state.active?.state === "running").length;
  const failing = all.filter((state) => state.enabled && failed(state)).length;
  const off = all.filter((state) => !state.enabled).length;
  const summary = [`${all.length} jobs`, running ? `${running} running` : "", failing ? `${failing} failing` : "", off ? `${off} disabled` : ""].filter(Boolean).join(" · ");

  return html`
    <div class="space-y-5" ${live(ctx)}>
      <div class="px-1 ${k.small} ${k.mute}">${summary}</div>
      ${files.length ? groups.map(([title, names]) => html`
        <section>${sectionLabel(title)}${swipeList(names.map((name) => jobRow(ctx, byName.get(name)!, states.get(name)!)))}</section>`) : emptyCard({ title: "No jobs yet", text: "No jobs registered in any app.ts yet.", icon: "timer" })}
    </div>`;
};

export const actions = { cancel, run, toggle };
