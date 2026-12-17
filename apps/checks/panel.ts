import { action, argText } from "@ravel/action.ts";
import { clientScript } from "@ravel/client.ts";
import { html, type Raw } from "@ravel/html.ts";
import { bar, barButton } from "@ravel/nav.ts";
import type { Ctx } from "@ravel/types.ts";
import { k, screen } from "@ravel/ui/base.ts";
import { badge, button } from "@ravel/ui/controls.ts";
import { formField } from "@ravel/ui/fields.ts";
import { group, row, sectionLabel } from "@ravel/ui/list.ts";
import { actions, fingerprint } from "./actions.ts";
import { approvalOf } from "./db.ts";
import { isDate, finishedMonths, monthEnd, rangeText } from "./dates.ts";
import { siteToday } from "./env.ts";
import { dayText, fmt } from "./format.ts";
import { explainMessage, fixMessage } from "./fix.ts";
import { canEdit } from "./guard.ts";
import { loadChecks } from "./api.ts";
import { rangeLabel, sentence, shortLabel, toneOf } from "./marks.ts";
import { leadGap } from "./status.ts";
import type { Gap, Mark } from "./types.ts";

export { actions };

const KEY = /^[A-Za-z0-9._-]+$/;
const SIGNALS = "{ckError: '', ckperiod: '', ckvalue: '', ckhow: 'report', cknote: '', ckCopied: false}";
const LINK = "cursor-pointer border-0 bg-transparent p-0 text-left";

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const monthLabel = (span: { from: string; to: string }) =>
  span.from.endsWith("-01") && span.to === monthEnd(span.from)
    ? new Date(`${span.from}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
    : rangeText({ from: dayText(span.from), to: dayText(span.to) });

const note = (text: string) => html`<p class="m-0 pb-3 pr-[var(--ui-gutter)] ${k.small} ${k.mute}">${text}</p>`;

const who = (gap: Gap) => `${gap.by === "person" ? `Confirmed by ${cap(gap.name)}` : "Sent by Claude"} · ${gap.note ? `${gap.how}: ${gap.note}` : gap.how}`;

function totalsRows(ctx: Ctx, mark: Mark, edit: boolean): Raw[] {
  const rows = mark.gaps.map((gap) => row({
    title: monthLabel(gap),
    children: note(who(gap)),
    trail: html`<div class="flex items-center gap-3">
      <div class="text-right"><div class="font-semibold tabular-nums ${gap.ok ? "" : k.warn}">${fmt(gap.total, mark.unit)}</div><div class="${k.tiny} ${k.mute}">site ${gap.page === undefined ? "none" : fmt(gap.page, mark.unit)}</div></div>
      ${edit && gap.by === "person" ? html`<button type="button" class="${LINK} min-h-10 px-1 ${k.small} ${k.accent}" aria-label="Remove the total for ${monthLabel(gap)}" data-on:click="${action(ctx, "remove", { key: mark.key, gfrom: gap.from, gto: gap.to })}">Remove</button>` : ""}
    </div>`,
  }));
  for (const gap of mark.missing) rows.push(row({ title: monthLabel(gap), sub: "No total from the source yet", trail: html`<span class="${k.mute}">-</span>` }));
  return rows;
}

function approval(ctx: Ctx, mark: Mark, edit: boolean): Raw {
  const saved = approvalOf(mark.key);
  const title = mark.approved && saved ? `Approved by ${cap(saved.person)}` : saved ? "The definition changed" : "Not approved yet";
  const sub = mark.approved && saved ? dayText(new Date(saved.at).toISOString().slice(0, 10))
    : saved ? `${cap(saved.person)} approved an older version. Read the definition again and approve it.`
    : "The check can say Matches only after a person approves this definition.";
  const text = note(sub);
  const button_ = edit && !mark.approved
    ? html`<button type="button" class="${LINK} mt-2" data-on:click="ravel.haptic('success'); ${action(ctx, "approve", { key: mark.key, seen: fingerprint(mark.definition) })}">${button({ kind: "primary", label: "Approve this definition", size: "sm" })}</button>`
    : "";
  return html`<div>${row({ title, children: text, trail: mark.approved ? badge({ label: "Approved", tone: "good", size: "sm" }) : "" })}${button_ ? html`<div class="px-[var(--ui-gutter)] pb-3">${button_}</div>` : ""}</div>`;
}

function typeIn(ctx: Ctx, mark: Mark): Raw | "" {
  const months = finishedMonths(mark.from, mark.to, siteToday(ctx.at));
  if (!months.length) return "";
  const options = months.map((span) => ({ value: `${span.from}|${span.to}`, label: monthLabel(span) }));
  const hows = [{ value: "report", label: "A report" }, { value: "list", label: "A list" }, { value: "query", label: "A query" }];
  return html`<section class="flex flex-col gap-3">
    ${sectionLabel("Type in the source's total")}
    <p class="m-0 ${k.small} ${k.mute}">Read the total from the source's own count or report, not from this site.</p>
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      ${formField({ name: "ckperiod", label: "Month", type: "select", options })}
      ${formField({ name: "ckvalue", label: "Total", type: "text", placeholder: mark.unit === "usd" ? "For example 3800000" : "For example 2788" })}
      ${formField({ name: "ckhow", label: "Where it came from", type: "select", options: hows })}
      ${formField({ name: "cknote", label: "Which list or report", type: "text", placeholder: "Optional" })}
    </div>
    <div><button type="button" class="${LINK}" data-on:click="ravel.haptic('success'); ${action(ctx, "total", { key: mark.key })}">${button({ kind: "primary", label: "Save this total" })}</button></div>
  </section>`;
}

function notChecked(ctx: Ctx, key: string): Raw {
  return screen({ kind: "phone", bg: "wash", inline: true, children: html`<div data-checks-panel class="flex flex-col gap-3 px-[var(--ui-gutter)] pb-6 pt-4">
    ${bar({ title: "Checks", toolbar: [barButton({ label: "Close", icon: "x-mark", on: "ravel.close()" })] })}
    <p class="m-0 ${k.body}">This number is not being checked. <a href="/checks" class="${k.accent}">Open the Checks page</a> to turn its check back on.</p>
  </div>` });
}

export default async (ctx: Ctx) => {
  if (!ctx.owner) return html``;
  const { key, from, to } = ctx.props;
  if (!KEY.test(key ?? "") || !isDate(from) || !isDate(to)) return html``;
  const mark = (await loadChecks(ctx, from, to)).mark(key);
  if (!mark) return notChecked(ctx, key);
  const edit = canEdit(ctx);
  const showFix = mark.status !== "matched" && (mark.status !== "unchecked" || mark.missing.length > 0);
  const found = mark.status === "off" || mark.status === "problem" ? [...(leadGap(mark) ? mark.problems : mark.problems.slice(1)), ...mark.inherited] : [];
  return screen({ kind: "phone", bg: "wash", inline: true, children: html`<div data-checks-panel data-ui="checks-panel" class="flex flex-col gap-5 px-[var(--ui-gutter)] pb-8 pt-4" data-signals__ifmissing="${SIGNALS}">
    ${await clientScript(import.meta.resolve("./panel.client.ts"), { id: "checks-panel" })}
    ${bar({ title: mark.label, toolbar: [barButton({ label: "Close", icon: "x-mark", on: "ravel.close()" })] })}
    <header class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center gap-2">${badge({ label: shortLabel(mark, true), tone: toneOf(mark), size: "md" })}<span class="${k.small} ${k.mute}">${rangeLabel(mark)}</span></div>
      <div class="text-[32px] font-bold leading-none tabular-nums">${mark.value === undefined ? "No number" : fmt(mark.value, mark.unit)}</div>
      <p class="m-0 ${k.body}">${sentence(mark)}</p>
      ${found.length ? html`<ul class="m-0 flex list-disc flex-col gap-1 pl-5 ${k.small} ${k.mute}">${found.map((text) => html`<li>${text}</li>`)}</ul>` : ""}
    </header>
    <p class="m-0 min-h-0 ${k.small} ${k.warn}" data-show="$ckError" data-text="$ckError" role="alert"></p>
    <section>${sectionLabel("Where this number comes from")}${group([row({ title: "Source", children: note(mark.source) }), row({ title: "Definition", children: note(mark.definition) }), approval(ctx, mark, edit)])}</section>
    <section>${sectionLabel("Totals from the source")}${group(totalsRows(ctx, mark, edit).length ? totalsRows(ctx, mark, edit) : [row({ title: "No total yet", sub: "Ask your Claude to send one per finished month." })])}</section>
    ${mark.uses.length ? html`<section>${sectionLabel("Calculated from")}${group(mark.uses.map((use) => row({ title: use.label, sub: use.stopped ? "Not being checked" : use.status === "matched" ? "Matches the source" : use.status === "unchecked" ? "Not checked yet" : use.status === "off" ? "Off" : "Has a problem", trail: badge({ label: use.stopped ? "Stopped" : cap(use.status), tone: use.status === "matched" ? "good" : use.status === "unchecked" ? "neutral" : "warn", size: "sm" }) })))}</section>` : ""}
    ${mark.rules.length ? html`<section>${sectionLabel("Rules")}${group(mark.rules.map((rule) => row({ title: rule.label, children: rule.problem ? note(rule.problem) : "", trail: badge({ label: rule.problem ? "Broken" : "Passed", tone: rule.problem ? "warn" : "good", size: "sm" }) })))}</section>` : ""}
    ${edit ? typeIn(ctx, mark) : ""}
    <section class="flex flex-col gap-2">
      <div class="flex flex-wrap gap-2">
        ${showFix ? html`<button type="button" class="${LINK}" data-on:click="ravel.haptic('tap'); checksPanel.copy(el).then((ok) => $ckCopied = ok)">${button({ kind: "outline", label: html`<span data-text="$ckCopied ? 'Copied. Paste it to your Claude.' : 'Copy the fix for my Claude'">Copy the fix for my Claude</span>` })}</button>` : ""}
        <button type="button" class="${LINK}" data-on:click="ravel.haptic('tap'); checksPanel.explain(el)">${button({ kind: "outline", label: "Explain the gap" })}</button>
        ${edit ? html`<button type="button" class="${LINK}" data-on:click="ravel.haptic('tap'); ${action(ctx, "stop", { key: mark.key })}">${button({ kind: "plain", label: "Stop checking this" })}</button>` : ""}
      </div>
      <p class="m-0 ${k.tiny} ${k.mute}">Stopping removes the mark from your pages. You can turn it back on from the Checks page.</p>
    </section>
    <textarea hidden readonly data-ck="fix" aria-hidden="true">${fixMessage(mark)}</textarea>
    <textarea hidden readonly data-ck="explain" aria-hidden="true">${explainMessage(mark)}</textarea>
  </div>` });
};
