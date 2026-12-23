import { action } from "@ravel/action.ts";
import { html, type Raw } from "@ravel/html.ts";
import { bar, barButton } from "@ravel/nav.ts";
import type { Ctx } from "@ravel/types.ts";
import { approve, fingerprint, remove, stop, total } from "./actions.ts";
import { loadChecks } from "./page.ts";
import { dayText, finishedMonths, isDate, monthEnd, rangeDays } from "./dates.ts";
import { approvalOf } from "./db.ts";
import { siteToday } from "./env.ts";
import { fmt, isMoney, plural } from "./format.ts";
import { canEdit, cap } from "./guard.ts";
import { leadGap } from "./status.ts";
import type { Gap, Mark } from "./types.ts";
import { explainMessage, sentence, shortLabel } from "./words.ts";
import { k, screen } from "@ravel/ui/base.ts";
import { toneOf } from "./mark.ts";
import { badge, button } from "@ravel/ui/controls.ts";
import { formField } from "@ravel/ui/fields.ts";
import { group, row, sectionLabel } from "@ravel/ui/list.ts";

export const actions = { approve, total, remove, stop };

const KEY = /^[A-Za-z0-9._-]+$/;
const PLAIN = "cursor-pointer border-0 bg-transparent p-0 text-left";
const TAP = `${PLAIN} inline-flex min-h-10 items-center`;

const month = (span: { from: string; to: string }) =>
  span.from.endsWith("-01") && span.to === monthEnd(span.from)
    ? new Date(`${span.from}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
    : rangeDays(span);

/** The panel's badge already says by how much, so a gap reads as the two figures, with its dates only when they are part of the range. */
function plain(mark: Mark): string {
  const gap = mark.inheritedOnly ? undefined : leadGap(mark);
  if (!gap) return sentence(mark);
  const when = gap.from === mark.from && gap.to === mark.to ? "" : `For ${month(gap)}: `;
  const page = gap.page === undefined ? "The page has no number." : `The page says ${fmt(gap.page, mark.unit)}.`;
  return `${when}${page} ${cap(mark.source)} says ${fmt(gap.total, mark.unit)}.`;
}

const block = (children: Raw | string | (Raw | string)[]) => html`<div class="${k.card} flex flex-col gap-2 px-[var(--ui-gutter)] py-3">${children}</div>`;

const from = (gap: Gap) => `${gap.by === "person" ? `Typed in by ${cap(gap.name)}` : "From your Claude"}${gap.note ? ` · ${gap.note}` : ""}`;

function definition(ctx: Ctx, mark: Mark, edit: boolean): Raw {
  const saved = approvalOf(mark.key);
  const state = mark.approved && saved
    ? `Approved by ${cap(saved.person)} on ${dayText(new Date(saved.at).toISOString().slice(0, 10))}.`
    : saved ? `The wording changed since ${cap(saved.person)} approved it.` : "Nobody has approved this wording yet.";
  return html`<section>${sectionLabel("How it is counted")}${block([
    html`<p class="m-0 ${k.body}">${mark.definition}</p>`,
    html`<p class="m-0 ${k.small} ${k.mute}">From ${mark.source}. ${state}</p>`,
    edit && !mark.approved
      ? html`<div><button type="button" class="${TAP}" data-on:click="ravel.haptic('success'); ${action(ctx, "approve", { key: mark.key, seen: fingerprint(mark.definition) })}">${button({ kind: "outline", label: "Approve", size: "sm" })}</button></div>`
      : "",
  ])}</section>`;
}

function totals(ctx: Ctx, mark: Mark, edit: boolean): Raw | "" {
  const months = finishedMonths(mark.from, mark.to, siteToday(ctx.at));
  if (!mark.gaps.length && !months.length) return "";
  const rows = mark.gaps.map((gap) => row({
    title: month(gap),
    sub: from(gap),
    lines: 2,
    trail: html`<div class="text-right">
      <div class="font-semibold tabular-nums ${gap.ok ? k.ink : k.warn}">${fmt(gap.total, mark.unit)}</div>
      <div class="${k.tiny} tabular-nums ${k.mute}">page ${gap.page === undefined ? "none" : fmt(gap.page, mark.unit)}</div>
    </div>${edit && gap.by === "person" ? html`<button type="button" class="${TAP} min-w-10 justify-center ${k.small} ${k.accent}" aria-label="Remove the total for ${month(gap)}" data-on:click="${action(ctx, "remove", { key: mark.key, gfrom: gap.from, gto: gap.to })}">Remove</button>` : ""}`,
  }));
  const missing = mark.missing.length ? `No total yet for ${mark.missing.length === 1 ? month(mark.missing[0]) : plural(mark.missing.length, "month")}.` : "";
  return html`<section>${sectionLabel(`What ${mark.source} says`)}
    ${rows.length ? group(rows) : ""}
    ${missing ? html`<p class="m-0 pt-2 ${k.small} ${k.mute}">${missing}</p>` : ""}
    ${edit && months.length ? typeIn(ctx, mark, months) : ""}
  </section>`;
}

function typeIn(ctx: Ctx, mark: Mark, months: { from: string; to: string }[]): Raw {
  const options = months.map((span) => ({ value: `${span.from}|${span.to}`, label: month(span) })).reverse();
  return html`<details class="pt-1">
    <summary class="inline-flex min-h-10 cursor-pointer list-none items-center">${button({ kind: "outline", icon: "plus", label: "Type in a total", size: "sm" })}</summary>
    <div class="flex flex-col gap-3 pt-1" data-signals__ifmissing="{ckperiod: '${options[0].value}', ckvalue: '', ckhow: 'report', cknote: ''}">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        ${formField({ name: "ckperiod", label: "Month", type: "select", options })}
        ${formField({ name: "ckvalue", label: "Total", type: "text", placeholder: isMoney(mark.unit) ? "4250.00" : "128" })}
      </div>
      <div><button type="button" class="${TAP}" data-on:click="ravel.haptic('success'); ${action(ctx, "total", { key: mark.key })}">${button({ kind: "primary", label: "Save total", size: "sm" })}</button></div>
    </div>
  </details>`;
}

const frame = (title: string, children: Raw | Raw[]) => screen({ kind: "phone", bg: "wash", inline: true, children: html`<div data-checks-panel data-ui="checks-panel" class="flex flex-col gap-4 px-[var(--ui-gutter)] pb-8 pt-4" data-signals__ifmissing="{ckError: ''}">
  ${bar({ title, toolbar: [barButton({ label: "Close", icon: "x-mark", on: "ravel.close()" })] })}
  ${children}
</div>` });

/** The sheet a mark opens. */
export async function panel(ctx: Ctx) {
  if (!ctx.owner) return html``;
  const { key, from: start, to } = ctx.props;
  if (!KEY.test(key ?? "") || !isDate(start) || !isDate(to) || start > to) return html``;
  const checks = await loadChecks(ctx, start, to);
  const mark = checks.mark(key);
  if (!mark) {
    return frame("Checks", html`<p class="m-0 ${k.body}">This number is not being checked. Ask Claude to check it again any time.</p>`);
  }
  const edit = canEdit(ctx);
  const others = mark.status === "off" || mark.status === "problem" ? [...(leadGap(mark) ? mark.problems : mark.problems.slice(1)), ...(mark.inheritedOnly ? [] : mark.inherited)] : [];
  return frame(mark.label, html`
    <header class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center gap-2">${badge({ label: shortLabel(mark, true), tone: toneOf(mark) })}<span class="${k.small} ${k.mute}">${month(mark)}</span></div>
      <div class="text-[32px] font-bold leading-none tabular-nums">${mark.value === undefined ? "No number" : fmt(mark.value, mark.unit)}</div>
      <p class="m-0 ${k.body}">${plain(mark)}</p>
      ${others.map((text) => html`<p class="m-0 ${k.body}">${text}</p>`)}
    </header>
    <p class="m-0 min-h-0 ${k.small} ${k.warn}" data-show="$ckError" data-text="$ckError" role="alert" style="display:none"></p>
    <div><button type="button" class="${TAP}" data-ask="${explainMessage(mark)}" data-on:click="ravel.haptic('tap'); const q = el.dataset.ask; ravel.close(); setTimeout(() => ravelChat.ask(q), 300)">${button({ kind: "primary", icon: "sparkle", label: "Explain in chat" })}</button></div>
    ${totals(ctx, mark, edit)}
    ${definition(ctx, mark, edit)}
    ${edit ? html`<div class="flex flex-col items-start">
      <button type="button" class="${TAP} ${k.small} ${k.mute}" data-on:click="ravel.haptic('tap'); ${action(ctx, "stop", { key: mark.key })}">Stop checking this</button>
      <p class="m-0 ${k.tiny} ${k.mute}">The mark goes away. Ask Claude to check it again any time.</p>
    </div>` : ""}
  `);
}

export default panel;
