// Snow's page parts, built from RavelUI: a labelled section, grouped rows, a card, a link row, a collapsible row and an empty state.
import { html, type Raw } from "@ravel/html.ts";
import type { Content } from "@ravel/ui/base.ts";
import { panel } from "@ravel/ui/data.ts";
import { group, row, sectionLabel, value } from "@ravel/ui/list.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import { icon } from "@ravel/ui/icons.ts";
import { DAYS, HOURLY, MODELS, PACK, RESORTS } from "./db.ts";

export { emptyCard, panel, row };

/** A heading line (with a note and a menu at its right) over its body. */
export const sect = (title: string, body: Content, o: { note?: string; menu?: Content } = {}): Raw => html`
  <section class="flex min-w-0 flex-col">${sectionLabel(title, { trail: o.note || o.menu ? html`<span class="flex items-center gap-2 font-normal">${o.note}${o.menu}</span>` : undefined })}${body}</section>`;

/** Rows in one rounded card with hairlines between them; arrays of rows are flattened. */
export const rowGroup = (...parts: (Content | Content[])[]): Raw => group(parts.flat() as Content[]);

export const ASK_WHERE = `the snow plugin, tables ${[RESORTS, HOURLY, DAYS, MODELS, PACK].join(", ")}`;

/** A card with a RavelUI panel's padding. */
export const card = (body: Content, cls = ""): Raw => panel({ children: html`<div class="${cls}">${body}</div>` });

/** A row that links: title, note, a value and a chevron. */
export const linkRow = (o: { href: string; title: string; note?: string; value?: string }): Raw =>
  html`<a href="${o.href}" data-on:click="ravel.haptic('tap')" class="block text-inherit no-underline">${row({ title: o.title, sub: o.note, trail: o.value ? value(o.value, { chevron: true }) : undefined })}</a>`;

/** A row that opens a list: title, a note, a count and a chevron; `open` and `toggle` are Datastar expressions. */
export const disclosure = (o: { title: string; note?: string; value?: string; open: string; toggle: string; body: Content }): Raw => html`
  <div>
    <button type="button" data-on:click="ravel.haptic('select'); ${o.toggle}" class="block w-full text-left">${row({ title: o.title, sub: o.note, trail: html`<span>${o.value}</span><span data-class="{'rotate-180': ${o.open}}" class="inline-flex transition-transform">${icon("caretDown", "", 14)}</span>` })}</button>
    <div data-show="${o.open}" style="display:none">${o.body}</div>
  </div>`;

export const chartOnly = (chart: Content): Raw => html`<div class="sn-chart">${chart}</div>`;
export const nothing = (message: string): Raw => html`<p class="m-auto text-center text-sm sn-mute">${message}</p>`;
