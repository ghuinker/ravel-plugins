import { action } from "@ravel/action.ts";
import { html, type Raw } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { k, screen } from "@ravel/ui/base.ts";
import { badge, button, chip } from "@ravel/ui/controls.ts";
import { pageHeader } from "@ravel/ui/shell.ts";
import { sectionLabel } from "@ravel/ui/list.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import { actions } from "./actions.ts";
import { loadChecks } from "./api.ts";
import { ownTrouble } from "./status.ts";
import { monthEnd, monthStart, monthsIn } from "./dates.ts";
import { checksOn } from "./enabled.ts";
import { siteToday } from "./env.ts";
import { canEdit } from "./guard.ts";
import { addDays } from "../../lib/time.ts";
import { confirmSection, markRows, nothingToCompare, notCheckedSection, stoppedSection } from "./page.ts";

export { actions };

const LINK = "cursor-pointer border-0 bg-transparent p-0 text-left";
const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

function periodsFor(today: string) {
  const year = today.slice(0, 4);
  const list = [{ id: "ytd", label: `${year} year to date`, from: `${year}-01-01`, to: `${year}-12-31` }];
  for (const span of monthsIn(`${year}-01-01`, today).reverse()) {
    list.push({ id: span.from.slice(0, 7), label: monthName(span.from.slice(0, 7)), from: span.from, to: span.to });
  }
  return list;
}

function picker(list: ReturnType<typeof periodsFor>, active: string): Raw {
  return html`<nav class="flex flex-wrap items-center gap-2" aria-label="Period">${list.map((period) => html`<a class="no-underline" href="/checks?period=${period.id}" aria-current="${period.id === active ? "page" : "false"}">${chip({ label: period.label, active: period.id === active })}</a>`)}</nav>`;
}

function summaryLine(counts: { bad: number; matched: number; open: number; total: number }): Raw {
  if (counts.bad) return html`<p class="m-0 ${k.body}">${badge({ label: `${counts.bad} to check`, tone: "warn", size: "md" })} <span class="${k.mute}">${counts.matched} of ${counts.total} match their source.</span></p>`;
  if (counts.matched === counts.total) return html`<p class="m-0 ${k.body}">${badge({ label: "All match", tone: "good", size: "md" })} <span class="${k.mute}">Every number with a check matches its source.</span></p>`;
  return html`<p class="m-0 ${k.body} ${k.mute}">${counts.matched} of ${counts.total} match their source. ${counts.open} not checked yet.</p>`;
}

/** /checks: every number with a check, problems first, and the totals still to confirm. */
export default async function Checks(ctx: Ctx) {
  if (!ctx.owner) return html``;
  const today = siteToday(ctx.at);
  const list = periodsFor(today);
  const asked = ctx.query.get("period") ?? "ytd";
  const period = list.find((entry) => entry.id === asked) ?? list[0];
  const edit = canEdit(ctx);
  const frame = (children: Raw) => screen({ kind: "desktop", bg: "wash", inline: true, children: html`<div data-ui="checks" class="mx-auto flex w-full max-w-[56rem] flex-col gap-4 px-[var(--ui-gutter)] pb-10 pt-16 md:pt-10" data-signals__ifmissing="{ckError: '', cm0: '', cm1: '', cm2: '', cm3: '', cm4: '', cm5: '', cm6: '', cm7: '', cm8: '', cm9: '', cm10: '', cm11: '', cm12: '', cm13: '', cm14: '', cm15: ''}">
    ${pageHeader({ title: "Checks", sub: "Whether the numbers on your pages match where they come from." })}
    ${children}
  </div>` });

  if (!checksOn()) {
    const turnOn = edit ? html`<button type="button" class="${LINK}" data-on:click="ravel.haptic('success'); ${action(ctx, "setShow", { on: "1" })}">${button({ kind: "primary", label: "Turn checks on" })}</button>` : "";
    return frame(html`<div>${emptyCard({ title: "Checks are off", text: "Your pages show no marks and your Claude is told checks are off. Saved totals and approvals are kept.", icon: "check" })}<div class="pt-3">${turnOn}</div><p class="m-0 min-h-0 ${k.small} ${k.warn}" data-show="$ckError" data-text="$ckError" role="alert"></p></div>`);
  }

  const checks = await loadChecks(ctx, period.from, period.to);
  const marks = checks.all();
  const stopped = checks.stopped();
  const without = checks.withoutCheck();
  if (!marks.length && !stopped.length) {
    return frame(emptyCard({ title: "No checks yet", text: "A check compares a number on a page with its source. Ask your Claude: Add checks to my funnel page.", icon: "check" }));
  }
  const bad = marks.filter((mark) => mark.status === "problem" || mark.status === "off");
  const matched = marks.filter((mark) => mark.status === "matched");
  const none = marks.filter((mark) => mark.status === "unchecked" && mark.value === undefined && !mark.typedIn);
  const open = marks.filter((mark) => mark.status === "unchecked" && !none.includes(mark));
  const lastMonth = monthStart(addDays(monthStart(today), -1));
  const confirm = await loadChecks(ctx, lastMonth, monthEnd(lastMonth));

  return frame(html`
    ${picker(list, period.id)}
    ${marks.length ? summaryLine({ bad: bad.filter(ownTrouble).length, matched: matched.length, open: open.length + none.length, total: marks.length }) : ""}
    <p class="m-0 min-h-0 ${k.small} ${k.warn}" data-show="$ckError" data-text="$ckError" role="alert"></p>
    ${bad.length ? html`<section>${sectionLabel("Needs a look")}${markRows(bad)}</section>` : ""}
    ${open.length ? html`<section>${sectionLabel("Not checked yet")}${markRows(open)}</section>` : ""}
    ${matched.length ? html`<section>${sectionLabel("Matches the source")}${markRows(matched)}</section>` : ""}
    ${none.length ? nothingToCompare(none) : ""}
    ${edit ? confirmSection(ctx, confirm.all(), lastMonth, monthName(lastMonth.slice(0, 7))) : ""}
    ${without.length ? notCheckedSection(without) : ""}
    ${stopped.length ? stoppedSection(ctx, stopped, edit) : ""}
  `);
}
