import { html } from "@ravel/html.ts";
import { k } from "@ravel/ui/base.ts";
import { button, chip } from "@ravel/ui/controls.ts";
import { group, row as listRow, sectionLabel } from "@ravel/ui/list.ts";
import { menu, type MenuOption } from "@ravel/ui/menu.ts";
import { askAction } from "@ravel/ui/swipe.ts";
import { tagsOf, type Tag } from "@app/tags/api.ts";
import { longWhen, minutesLabel, money, plural } from "./format.ts";
import { chatActions, openChat, tagChips } from "./list.ts";
import type { ChatRow } from "./stats.ts";

const fact = (label: string, value: string) => listRow({ title: html`<span class="${k.mute} font-normal">${label}</span>`, trail: html`<b class="${k.ink} font-semibold">${value}</b>` });

/** The card beside the list (desktop) for the picked chat; one per chat, shown while it is `$sel`. Its ⋮ menu is the only one for a chat. */
export function preview(name: string, row: ChatRow, tags: Tag[], zone: string, index: number) {
  const have = tagsOf("chat", row.id);
  const options: MenuOption[] = [...chatActions(name, row, tags.length > 0, true), askAction("chat", row.id)].map((a) => ({ label: a.label, icon: a.icon, run: a.run ?? "", danger: a.danger }));
  return html`
    <div class="space-y-3" data-show="$sel === '${row.id}'" style="display:none">
      <div class="flex items-center justify-between gap-2">
        <button type="button" data-on:click="ravel.haptic('tap'); $sel = ''" class="${k.accent} ${k.small}">‹ Overview</button>
        ${menu({ key: `cv-${index}`, title: row.title, label: "Chat options", options })}
      </div>
      <div class="space-y-3 ${k.card} p-4">
        <h2 class="break-words ${k.heading} text-[18px]">${row.title}</h2>
        ${row.summary ? html`<p class="${k.small} ${k.ink}">${row.summary}</p>` : ""}
        ${row.firstAsk ? html`<div class="${k.small}"><div class="${k.tiny} font-semibold uppercase tracking-[.04em] ${k.mute}">You asked</div><p class="${k.ink}">${row.firstAsk}</p></div>` : ""}
        ${row.preview ? html`<div class="${k.small}"><div class="${k.tiny} font-semibold uppercase tracking-[.04em] ${k.mute}">Last reply</div><p class="${k.ink}">${row.preview}</p></div>` : ""}
        ${row.touched.length ? html`<div class="flex flex-wrap gap-1.5">${row.touched.map((app) => chip({ label: app, size: "sm" }))}</div>` : ""}
        <button type="button" class="block w-full" data-on:click="ravel.haptic('success'); ${openChat(row.id)}">${button({ kind: "primary", block: true, label: "Continue this chat" })}</button>
      </div>
      ${group([
        fact("Started", longWhen(row.startedAt, zone)),
        fact("Messages", `${plural(row.sent, "sent")}, ${row.messages} in all`),
        fact("Time", minutesLabel(row.activeMinutes)),
        fact("Cost", row.costUsd ? money(row.costUsd) : "None logged"),
      ])}
      ${tags.length ? html`<div>${sectionLabel("Tags")}<div class="flex flex-wrap gap-2">${tagChips(name, row.id, tags, have)}</div></div>` : ""}
    </div>`;
}
