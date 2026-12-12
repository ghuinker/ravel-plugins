import { html } from "@ravel/html.ts";
import type { Ctx } from "@ravel/types.ts";
import { k, screen } from "@ravel/ui/base.ts";
import { icon, type IconName } from "@ravel/ui/icons.ts";
import { pageHeader } from "@ravel/ui/shell.ts";
import { sectionLabel } from "@ravel/ui/list.ts";
import { tileGrid } from "@ravel/ui/tile.ts";
import { button } from "@ravel/ui/controls.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import { type Item, gallery, KINDS, PEOPLE } from "./api.ts";
import { SECTIONS } from "./items.ts";
import { imageSrc, syncImages } from "./img.ts";

const KIND_LABEL: Record<string, string> = { "": "Everything", work: "Work", life: "Life" };
const PEOPLE_LABEL: Record<string, string> = { "": "Anyone", solo: "Just me", team: "A team", family: "Family", clients: "Clients" };

const link = (kind: string, people: string) => {
  const q = new URLSearchParams();
  if (kind) q.set("kind", kind);
  if (people) q.set("people", people);
  return `/gallery${q.size ? `?${q}` : ""}`;
};

function pills(label: string, labels: Record<string, string>, values: string[], current: string, href: (value: string) => string) {
  return html`<div data-part="row" class="flex flex-wrap items-center gap-2">
    <span class="${k.small} ${k.mute} mr-1">${label}</span>
    ${["", ...values].map((value) =>
      html`<a href="${href(value)}" data-active="${value === current}" class="rounded-[var(--ui-pill-r,9999px)] px-[14px] py-[6px] no-underline ${k.small} ${
        value === current ? "bg-[var(--ui-accent)] font-medium text-white" : "bg-[var(--ui-chip)] text-[var(--ui-ink)]"
      }">${labels[value]}</a>`
    )}
  </div>`;
}

function card(item: Item, index: number) {
  const art = item.img
    ? html`<img src="${imageSrc(item.img)}" alt="${item.title}" loading="lazy" class="block aspect-[16/10] w-full object-cover object-top" />`
    : html`<div class="grid aspect-[16/10] w-full place-items-center bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]">${icon(item.icon as IconName, "", 36)}</div>`;
  return html`<article data-ui="gallery-item" data-item="${item.id}" class="flex h-full flex-col overflow-hidden ${k.card}" style="animation:g-rise .4s ${Math.min(index, 8) * 40}ms both">
    ${art}
    <div class="flex flex-1 flex-col gap-2 p-4">
      <h3 data-part="title" class="m-0 ${k.heading}">${item.title}</h3>
      <p data-part="sub" class="m-0 ${k.small} ${k.mute}">${item.text}</p>
      <p data-part="ask" class="m-0 mt-auto pt-2 ${k.small} italic ${k.ink}">"${item.ask}"</p>
      <button type="button" data-ask="${item.ask}" data-on:click="ravel.haptic('tap'); ravelChat.ask(el.dataset.ask)" class="mt-2 w-fit cursor-pointer border-0 bg-transparent p-0">${button({ kind: "soft", label: "Ask for this", icon: "arrowUp", size: "sm" })}</button>
    </div>
  </article>`;
}

/** What Ravel can do: examples by what people do, each with a picture and the sentence that asks for it. `?kind=work|life` and `?people=solo|team|family|clients` narrow it to one person. */
export default (ctx: Ctx) => {
  if (!ctx.owner) return html``;
  syncImages();
  const kind = KINDS.find((v) => v === ctx.query.get("kind")) ?? "";
  const people = PEOPLE.find((v) => v === ctx.query.get("people")) ?? "";
  const shown = gallery({ kind, people });
  const sections = SECTIONS.map((section) => ({ section, items: shown.filter((item) => item.section === section.id) })).filter((s) => s.items.length);
  let index = 0;
  return html`
    <style>@keyframes g-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){[data-ui=gallery-item]{animation:none!important}}</style>
    ${screen({ kind: "desktop", inline: true, bg: "wash", children: html`<div data-ui="gallery" class="mx-auto flex w-full max-w-[78rem] flex-col gap-4 px-4 pb-10 pt-16 md:px-8 md:pt-10">
      ${pageHeader({ title: "What Ravel can do", sub: "Pick anything you like and ask for it in a sentence. You can change it afterwards by asking again." })}
      <div class="flex flex-col gap-2">
        ${pills("For", KIND_LABEL, KINDS, kind, (v) => link(v, people))}
        ${pills("With", PEOPLE_LABEL, PEOPLE, people, (v) => link(kind, v))}
      </div>
      ${sections.length ? sections.map(({ section, items }) => html`<section data-section="${section.id}">
        ${sectionLabel(section.title, { trail: html`<span class="${k.tiny} font-normal ${k.faint}">${section.text}</span>` })}
        ${tileGrid({ cols: 3, items: items.map((item) => card(item, index++)) })}
      </section>`) : emptyCard({ title: "Nothing here yet", text: "Try another filter.", icon: "search", action: { label: "Show everything", href: "/gallery" } })}
    </div>` })}`;
};
