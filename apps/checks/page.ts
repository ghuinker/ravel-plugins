import { action } from "@ravel/action.ts";
import { html, type Raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { badge, button } from "@ravel/ui/controls.ts";
import { group, row, sectionLabel } from "@ravel/ui/list.ts";
import { monthEnd } from "./dates.ts";
import { dayText, fmt } from "./format.ts";
import { face, openPanel, sentence, shortLabel } from "./marks.ts";
import type { Mark } from "./types.ts";

const LINK = "cursor-pointer border-0 bg-transparent p-0 text-left";
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function whoLine(mark: Mark): string {
  const gap = [...mark.gaps].sort((a, b) => b.to.localeCompare(a.to))[0];
  if (!gap) return "";
  const by = gap.by === "person" ? `Confirmed by ${cap(gap.name)}` : "Sent by Claude";
  const more = mark.gaps.length > 1 ? ` · ${mark.gaps.length} totals` : "";
  return `${by} · ${gap.how}${more}`;
}

function markRow(mark: Mark): Raw {
  const bad = mark.status === "off" || mark.status === "problem";
  const detail = [sentence(mark), whoLine(mark)].filter(Boolean).join(" ");
  return html`<button type="button" aria-label="${mark.name}" data-checks-row="${mark.status}" class="${LINK} flex w-full min-h-[56px] items-start gap-3 px-[var(--ui-gutter)] py-3" data-on:click="ravel.haptic('tap'); ${openPanel(mark)}">
    <span class="mt-[2px] shrink-0">${face(mark)}</span>
    <span class="min-w-0 flex-1"><span class="block ${k.body} ${k.ink} font-medium">${mark.label}</span>${bad ? html`<span class="block ${k.small} font-medium ${mark.inheritedOnly ? k.mute : k.warn}">${shortLabel(mark, true)}</span>` : ""}<span class="block ${k.tiny} ${k.mute}">${detail}</span></span>
    <span class="shrink-0 ${k.body} ${k.ink} font-semibold tabular-nums">${mark.value === undefined ? "No number" : fmt(mark.value, mark.unit)}</span>
  </button>`;
}

export const markRows = (marks: Mark[]): Raw => group(marks.map(markRow));

/** One row per number that has no total from a person for last month: type the source's total and save. */
export function confirmSection(ctx: Ctx, marks: Mark[], month: string, label: string): Raw | "" {
  const span = { from: month, to: monthEnd(month) };
  const todo = marks.filter((mark) => mark.uses.length === 0 && !mark.typedIn && mark.value !== undefined
    && !mark.gaps.some((gap) => gap.by === "person" && gap.from === span.from && gap.to === span.to)).slice(0, 16);
  if (!todo.length) return "";
  const rows = todo.map((mark, index) => html`<div class="flex flex-wrap items-center gap-x-3 gap-y-2 px-[var(--ui-gutter)] py-3">
    <div class="min-w-0 flex-1 basis-52"><div class="${k.body} ${k.ink} font-medium">${mark.label}</div><div class="${k.small} ${k.mute}">The site says ${fmt(mark.value!, mark.unit)}. Source: ${mark.source}</div></div>
    <div class="flex items-center gap-2"><input type="text" inputmode="decimal" data-bind:cm${index} aria-label="${mark.label} total from the source for ${label}" placeholder="Total" class="block h-[40px] w-[8.5rem] min-w-0 rounded-[var(--ui-control-r,8px)] border bg-transparent px-3 text-right tabular-nums outline-none focus:border-[var(--ui-accent)] ${k.body} ${k.line} ${k.ink}"><button type="button" class="${LINK} min-h-10" data-on:click="ravel.haptic('success'); ${action(ctx, "confirm", { key: mark.key, gfrom: span.from, gto: span.to, field: `cm${index}` })}">${button({ kind: "outline", label: "Save", size: "sm" })}</button></div>
  </div>`);
  return html`<section>${sectionLabel(`Confirm ${label}`)}<p class="m-0 pb-2 ${k.small} ${k.mute}">Type the total from the source's own report or count, not from this site.</p>${group(rows)}</section>`;
}

export function notCheckedSection(items: { app: string; name: string }[]): Raw {
  return html`<section>${sectionLabel("Numbers with no check")}${group(items.map((item) => row({ title: item.name, sub: `Kept by ${item.app}. Ask your Claude to add a check for it.`, trail: badge({ label: "No check", tone: "neutral", size: "sm" }) })))}</section>`;
}

export function stoppedSection(ctx: Ctx, items: { key: string; label: string; person: string; at: number }[], edit: boolean): Raw {
  return html`<section>${sectionLabel("Not checked")}${group(items.map((item) => row({
    title: item.label,
    sub: `Stopped by ${cap(item.person)} on ${dayText(new Date(item.at).toISOString().slice(0, 10))}`,
    trail: edit ? html`<button type="button" class="${LINK} min-h-10" data-on:click="ravel.haptic('tap'); ${action(ctx, "resume", { key: item.key })}">${button({ kind: "outline", label: "Check again", size: "sm" })}</button>` : badge({ label: "Stopped", tone: "neutral", size: "sm" }),
  })))}</section>`;
}

/** Numbers with nothing to compare over the viewed dates, as one quiet line. */
export function nothingToCompare(marks: Mark[]): Raw {
  return html`<p class="m-0 ${k.small} ${k.mute}">Nothing to compare for these dates: ${marks.map((mark) => mark.label).join(", ")}.</p>`;
}
