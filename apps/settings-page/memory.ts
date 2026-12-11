import { action, argText } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { job, live } from "@ravel/job.ts";
import type { Run } from "@ravel/job.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { button } from "@ravel/ui/controls.ts";
import { chevron, group, row, sectionLabel } from "@ravel/ui/list.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import { TEXTAREA } from "./ui.ts";
import { isMemoryFile, listMemories } from "./memory-files.ts";
import type { Memory } from "./memory-files.ts";

const TYPE_ORDER = ["user", "feedback", "project", "reference"];
const TYPE_LABELS: Record<string, string> = { user: "About you", feedback: "How you like to work", project: "Projects", reference: "References" };

// The file name is checked against a strict pattern, so it is safe in a signal name and a URL.
const signal = (file: string) => `mem_${file.replace(/\.md$/, "").replaceAll("-", "_")}`;

const JOB = "memory-change";
const RUNS_LOOKED_AT = 20;

// The site can't write to Claude's memory folder (its changes never reach the real files), so Save and Forget start
// a background job: a Claude run, which can. The fragment is live, so it refreshes when the job finishes.

export async function save(ctx: Ctx) {
  const file = argText(ctx, "file");
  if (isMemoryFile(file)) await job.start(JOB, { file, kind: "save", text: String(ctx.signals[signal(file)] ?? "") });
}

export async function forget(ctx: Ctx) {
  const file = argText(ctx, "file");
  if (isMemoryFile(file)) await job.start(JOB, { file, kind: "forget" });
}

const spinner = html`<svg class="mr-2 inline size-3.5 animate-spin align-[-3px]" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3" opacity=".25"/><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;

type Work = { busy: Map<string, string>; failed: Map<string, string> };

const card = (ctx: Ctx, memory: Memory, work: Work) => {
  const doing = work.busy.get(memory.file);
  const off = work.busy.size ? "disabled" : "";
  const label = (kind: string, text: string) => (doing === kind ? html`${spinner}${doing === "forget" ? "Forgetting…" : "Saving…"}` : text);
  return html`
  <details class="group">
    <summary class="block cursor-pointer list-none hover:bg-[var(--ui-wash)]">${row({ title: memory.name, sub: memory.description, lines: 2, trail: html`<span class="transition-transform group-open:rotate-90">${chevron()}</span>` })}</summary>
    <div class="space-y-3 px-[var(--ui-gutter)] pb-4">
      <textarea data-bind:${signal(memory.file)} rows="10" spellcheck="false" ${doing ? "readonly" : ""} class="${TEXTAREA}">${memory.text}</textarea>
      ${work.failed.has(memory.file) ? html`<p class="${k.small} ${k.bad}">That didn't work: ${work.failed.get(memory.file)}</p>` : ""}
      <div class="flex gap-2">
        <button type="button" ${off} data-on:click="ravel.haptic('success'); ${action(ctx, "save", { file: memory.file })}" class="cursor-pointer border-0 bg-transparent p-0 disabled:opacity-60">${button({ kind: "primary", label: label("save", "Save") })}</button>
        <button type="button" ${off} data-on:click="confirm('Forget this?') && (ravel.haptic('warning'), ${action(ctx, "forget", { file: memory.file })})" class="cursor-pointer border-0 bg-transparent p-0 disabled:opacity-60">${button({ kind: "outline", tone: "bad", label: label("forget", "Forget") })}</button>
      </div>
    </div>
  </details>`;
};

const section = (ctx: Ctx, type: string, memories: Memory[], work: Work) => html`
  <div>${sectionLabel(TYPE_LABELS[type] ?? type)}${group(memories.map((memory) => card(ctx, memory, work)))}</div>`;

export default async (ctx: Ctx) => {
  const memories = listMemories();
  if (!memories) return emptyCard({ title: "Memory isn't available", text: "Memory isn't available from the site right now.", icon: "info" });
  if (!memories.length) return emptyCard({ title: "Nothing remembered yet", text: "Tell Claude in the chat what to remember and it shows up here.", icon: "sparkle" });
  const runs: Run[] = await job.runs(JOB, RUNS_LOOKED_AT).catch(() => []);
  const work: Work = { busy: new Map(), failed: new Map() };
  const seen = new Set<string>();
  for (const run of [...runs].reverse()) {
    const { file, kind } = run.args as { file: string; kind: string };
    if (run.state === "queued" || run.state === "running") work.busy.set(file, kind);
  }
  for (const run of runs) {
    const { file } = run.args as { file: string };
    if (seen.has(file)) continue;
    seen.add(file);
    if (run.state === "failed") work.failed.set(file, run.error);
  }
  const types = [...new Set([...TYPE_ORDER, ...memories.map((memory) => memory.type)])];
  return html`
    <div class="space-y-6" ${live(ctx)}>
      ${types.map((type) => {
        const inType = memories.filter((memory) => memory.type === type);
        return inType.length ? section(ctx, type, inType, work) : "";
      })}
    </div>`;
};

export const actions = { forget, save };
