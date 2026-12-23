import { html, raw, type Raw } from "@ravel/html.ts";
import { openSheet } from "@ravel/nav.ts";
import { ref } from "@ravel/slot.ts";
import { leadGap } from "./status.ts";
import { fixSentence, shortLabel } from "./words.ts";
import type { Mark } from "./types.ts";
import { k } from "@ravel/ui/base.ts";

export type Tone = "good" | "warn" | "neutral";

export const toneOf = (mark: Mark): Tone => mark.status === "matched" ? "good" : mark.status === "unchecked" || mark.inheritedOnly ? "neutral" : "warn";

/** The expression that opens the panel for a number over its page's dates. */
export function openPanel(mark: Pick<Mark, "key" | "from" | "to">): string {
  if (!/^[A-Za-z0-9._-]+$/.test(mark.key)) throw new Error(`Bad number key ${mark.key}`);
  return openSheet(ref(import.meta, "./panel"), { key: mark.key, from: mark.from, to: mark.to }, "large");
}

const ROUND = "inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none";

const face = (mark: Mark): Raw =>
  mark.inheritedOnly && !leadGap(mark)
    ? html`<span aria-hidden="true" class="${ROUND} size-4 border border-[var(--ui-faint)] text-[10px] ${k.mute}">!</span>`
    : html`<span aria-hidden="true" class="${ROUND} size-5 bg-[var(--ui-warn-soft)] text-[13px] ${k.warn}">!</span>`;

const TIP_SHOW = "(()=>{if(!el.matches(':hover,:focus-visible'))return;let t=document.getElementById('ck-tip');if(!t){t=document.createElement('div');t.id='ck-tip';t.setAttribute('role','tooltip');t.style.cssText='position:fixed;z-index:99999;pointer-events:none;white-space:nowrap;font-family:inherit;font-size:12px;line-height:16px;font-weight:500;padding:4px 8px;border-radius:6px;background:var(--ui-ink,#222);color:var(--ui-card,#fff);box-shadow:0 2px 8px rgba(0,0,0,.25)';document.body.appendChild(t)}t.textContent=el.dataset.tip;t.style.display='block';const r=el.getBoundingClientRect(),w=t.offsetWidth,h=t.offsetHeight;t.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';t.style.top=(r.bottom+h+6>innerHeight-8?r.top-h-6:r.bottom+6)+'px'})()";
const TIP_HIDE = "(()=>{const t=document.getElementById('ck-tip');if(t)t.style.display='none'})()";

/**
 * The mark right after a number: just the icon, centred on the number's height, in a 40px tap target that adds no height.
 * The words show as a tooltip on hover and focus and are its name for screen readers. `fix` are the marks whose
 * calculation problems go into `data-checks-fix`.
 */
export function markButton(mark: Mark, fix: Mark[] = []): Raw {
  const mouse = "evt.pointerType === 'mouse'";
  const text = fix.map(fixSentence).filter(Boolean).join(" ");
  const attr = text ? html` data-checks-fix="${text}"` : raw("");
  const tip = html`aria-label="${mark.name}" data-tip="${shortLabel(mark, true)}" data-checks-mark="${mark.status}"${attr} data-on:pointerenter="${mouse} && ${TIP_SHOW}" data-on:pointerleave="${TIP_HIDE}" data-on:focus="${TIP_SHOW}" data-on:blur="${TIP_HIDE}"`;
  const box = "-mx-1.5 -my-5 inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-full border-0 bg-transparent px-1.5 align-middle";
  return html`<button type="button" ${tip} data-on:click="${TIP_HIDE}; ravel.haptic('tap'); ${openPanel(mark)}" class="${box} cursor-pointer">${face(mark)}</button>`;
}
