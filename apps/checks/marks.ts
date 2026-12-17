import { html, type Raw } from "@ravel/html.ts";
import { openSheet } from "@ravel/nav.ts";
import { ref } from "@ravel/slot.ts";
import { k } from "@ravel/ui/base.ts";
import { icon } from "@ravel/ui/icons.ts";
import { rangeText } from "./dates.ts";
import { dayText, fmt, fmtShort } from "./format.ts";
import { leadGap } from "./status.ts";
import type { Mark } from "./types.ts";

export type Tone = "good" | "warn" | "neutral";

export const toneOf = (mark: Mark): Tone => mark.status === "matched" ? "good" : mark.status === "unchecked" || mark.inheritedOnly ? "neutral" : "warn";

export const rangeLabel = (mark: Pick<Mark, "from" | "to">) => rangeText({ from: dayText(mark.from), to: dayText(mark.to) });

/** The short words beside a mark. A big gap is shortened (2.0M) unless `exact` is set; the panel gives the exact number. */
export function shortLabel(mark: Mark, exact = false): string {
  if (mark.status === "matched") return "Matches the source";
  if (mark.inheritedOnly) return `Uses ${mark.inheritedFrom}`;
  if (mark.status === "off" || mark.status === "problem") {
    const lead = leadGap(mark);
    if (lead?.gap !== undefined) return `Off by ${(exact ? fmt : fmtShort)(Math.abs(lead.gap), mark.unit)}`;
    if (lead) return "Site has none";
    return mark.status === "off" ? "Off" : "Needs a look";
  }
  return mark.typedIn ? "Typed in" : "Not checked";
}

/** One sentence that says where the number stands. */
export function sentence(mark: Mark): string {
  if (mark.status === "matched") return `Matches the source${mark.through ? ` through ${dayText(mark.through)}` : ""}.`;
  if (mark.inheritedOnly) return `${mark.inherited.join(" ")} It has no problem of its own.`;
  const worst = leadGap(mark);
  if (worst) {
    const size = worst.gap === undefined ? "" : `Off by ${fmt(Math.abs(worst.gap), mark.unit)}. `;
    const page = worst.page === undefined ? "the site has no number" : `the site says ${fmt(worst.page, mark.unit)}`;
    return `${size}For ${rangeText({ from: dayText(worst.from), to: dayText(worst.to) })} ${page} and the source says ${fmt(worst.total, mark.unit)}.`;
  }
  if (mark.status === "off") return mark.inherited[0] ?? "This number is off.";
  if (mark.status === "problem") return mark.problems[0] ?? mark.inherited[0] ?? "Something is wrong with this number.";
  if (mark.typedIn) return "This number is typed in by hand, so there is nothing to compare it with.";
  return `${mark.reason ?? "Not checked yet"}.`;
}

const ROUND = "inline-flex size-5 shrink-0 items-center justify-center rounded-full";

export function face(mark: Mark): Raw {
  if (mark.inheritedOnly) return html`<span aria-hidden="true" class="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-[var(--ui-faint)] text-[10px] font-bold leading-none ${k.mute}">!</span>`;
  if (mark.status === "matched") return html`<span aria-hidden="true" class="${ROUND} bg-[var(--ui-good-soft)] text-[var(--ui-good)]">${icon("check", "", 12)}</span>`;
  if (mark.status === "off" || mark.status === "problem") {
    return html`<span aria-hidden="true" class="${ROUND} bg-[var(--ui-warn-soft)] text-[13px] font-bold leading-none text-[var(--ui-warn)]">!</span>`;
  }
  if (mark.typedIn) return html`<span aria-hidden="true" class="inline-flex h-5 shrink-0 items-center rounded-full bg-[var(--ui-wash)] px-2 text-[12px] font-medium ${k.mute}">Typed in</span>`;
  return html`<span aria-hidden="true" class="inline-block size-[18px] shrink-0 rounded-full border-2 border-[var(--ui-faint)]"></span>`;
}

const TIP_SHOW = "(()=>{if(!el.matches(':hover,:focus-visible'))return;let t=document.getElementById('ck-tip');if(!t){t=document.createElement('div');t.id='ck-tip';t.setAttribute('role','tooltip');t.style.cssText='position:fixed;z-index:99999;pointer-events:none;white-space:nowrap;font-family:inherit;font-size:12px;line-height:16px;font-weight:500;padding:4px 8px;border-radius:6px;background:var(--ui-ink,#222);color:var(--ui-card,#fff);box-shadow:0 2px 8px rgba(0,0,0,.25)';document.body.appendChild(t)}t.textContent=el.dataset.tip;t.style.display='block';const r=el.getBoundingClientRect(),w=t.offsetWidth,h=t.offsetHeight;t.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';t.style.top=(r.bottom+h+6>innerHeight-8?r.top-h-6:r.bottom+6)+'px'})()";
const TIP_HIDE = "(()=>{const t=document.getElementById('ck-tip');if(t)t.style.display='none'})()";
const KEY = /^[A-Za-z0-9._-]+$/;

/** The expression that opens the panel for a number over its page's dates. */
export function openPanel(mark: Pick<Mark, "key" | "from" | "to">): string {
  if (!KEY.test(mark.key)) throw new Error(`Bad number key ${mark.key}`);
  return openSheet(ref(import.meta, "./panel"), { key: mark.key, from: mark.from, to: mark.to }, "large");
}

/** The mark right after a number, centred on its height: just the icon. A 40px tap target opens the panel on a tap or click; the words ("Off by 176") show as a tooltip on mouse hover and keyboard focus and are in the name for screen readers. */
export function markButton(mark: Mark): Raw {
  const mouse = "evt.pointerType === 'mouse'";
  return html`<button type="button" aria-label="${mark.name}" data-tip="${shortLabel(mark, true)}" data-checks-mark="${mark.status}" data-on:pointerenter="${mouse} && ${TIP_SHOW}" data-on:pointerleave="${TIP_HIDE}" data-on:focus="${TIP_SHOW}" data-on:blur="${TIP_HIDE}" data-on:click="${TIP_HIDE}; ravel.haptic('tap'); ${openPanel(mark)}" class="-mx-1.5 -my-5 inline-flex h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent px-1.5 align-middle">${face(mark)}</button>`;
}

/**
 * A small pill that links to the Checks page, such as "3 numbers to check".
 * It is 16px tall inside a 40px tap target with negative margins, so it can sit on a title's line without making the line taller.
 */
export function noticeLink(text: string): Raw {
  return html`<a href="/checks" class="-my-3 inline-flex min-h-10 shrink-0 items-center no-underline"><span class="inline-flex h-4 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--ui-warn-soft)] px-2 text-xs font-medium leading-none ${k.warn}"><span aria-hidden="true" class="font-bold">!</span>${text}</span></a>`;
}
