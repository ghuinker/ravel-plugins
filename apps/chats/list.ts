import { action } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { k } from "@ravel/ui/base.ts";
import { badge, chip, iconButton } from "@ravel/ui/controls.ts";
import { icon } from "@ravel/ui/icons.ts";
import { row as listRow, sectionLabel } from "@ravel/ui/list.ts";
import { menu, type MenuOption } from "@ravel/ui/menu.ts";
import { type RowAction, swipeList, swipeRow } from "@ravel/ui/swipe.ts";
import { maxTags, tagLabel, tagsOf, type Tag } from "@app/tags/api.ts";
import { groupOf, whenLabel } from "./format.ts";
import type { ChatRow } from "./stats.ts";

// Chat ids are UUIDv7 (checked by isChatId), so they are safe inside an expression.
export const openChat = (id: string) =>
  `$chatOpen = true, ravelChat.open('${id}'), setTimeout(() => document.querySelector('#claude-panel ravel-chat')?.focus(), 50)`;

const MAX_CHIPS = 2;

/** The filter menu: every filter with its count and a tick on the current one. A phone gets a sheet, a computer a popover. */
export function filterMenu(rows: ChatRow[], tags: Tag[], tagIds: Map<string, number[]>) {
  const live = rows.filter((row) => !row.hidden && !row.system);
  const option = (label: string, value: string, count: number): MenuOption => ({
    label: html`<span class="flex w-full items-center gap-3"><span class="min-w-0 flex-1 truncate">${label}</span><span class="${k.faint}">${count}</span><span class="w-4 ${k.accent}" data-show="$cf === '${value}'" style="display: none">${icon("tick", "", 16)}</span></span>`,
    run: `$cf = '${value}'`,
  });
  const options: MenuOption[] = [
    option("All chats", "all", live.length),
    option("Pinned", "pinned", live.filter((row) => row.pinned).length),
    option("Changed the site", "changed", live.filter((row) => row.touched.length).length),
    option("Had an error", "errored", live.filter((row) => row.errored).length),
    ...tags.map((tag) => option(tagLabel(tag), `tag-${tag.id}`, live.filter((row) => tagIds.get(row.id)?.includes(tag.id)).length)),
    { rule: true },
    option("System", "system", rows.filter((row) => row.system && !row.hidden).length),
    option("Hidden", "hidden", rows.filter((row) => row.hidden).length),
  ];
  const trigger = html`<span class="relative">${iconButton({ icon: "filter", kind: "round" })}<i class="absolute right-[7px] top-[7px] size-2 rounded-full bg-[var(--ui-accent)]" data-show="$cf !== 'all'" style="display: none"></i></span>`;
  return menu({ key: "chats-filter", title: "Show", label: "Filter", trigger, options });
}

export function toolbar(filters: ReturnType<typeof html>) {
  return html`
    <div class="flex items-center gap-2">
      <label class="flex h-[44px] min-w-0 flex-1 items-center gap-2 rounded-[var(--ui-pill-r,9999px)] px-4 ${k.bgCard} ${k.body} shadow-[0_0_0_1px_var(--ui-line)]">
        ${icon("search", k.mute, 16)}
        <input data-bind:cq type="search" placeholder="Search chats" aria-label="Search chats" class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--ui-faint)]" />
      </label>
      ${filters}
    </div>`;
}

/**
 * One chip per tag that toggles it on the chat. A chat that already has the most tags it may dims the rest and buzzes instead.
 * `after` runs once a tag was picked, e.g. to close the row that slid open.
 */
export function tagChips(name: string, id: string, tags: Tag[], have: Tag[], after = "") {
  const full = have.length >= maxTags();
  const pick = (value: number, label: string, on: boolean) => {
    const blocked = !on && value !== 0 && full;
    const run = blocked ? "ravel.haptic('warning')" : `ravel.haptic('select'); ${after}${action(name, "setTag", { id, tag: value, on: on || value === 0 ? 0 : 1 })}`;
    return html`<button type="button" data-on:click="${run}" class="${blocked ? "opacity-50" : ""}">${chip({ label, active: on, size: "sm" })}</button>`;
  };
  return html`${pick(0, "No tag", have.length === 0)}${tags.map((tag) => pick(tag.id, tagLabel(tag), have.some((one) => one.id === tag.id)))}`;
}

/** Tag chips that slide open under a row (the phone's way to tag a chat by hand). */
function tagPicker(name: string, id: string, tags: Tag[], have: Tag[]) {
  return html`<div class="cv-expand" data-class="{'is-open': $tagrow === '${id}'}"><div><div class="flex flex-wrap gap-2 px-[var(--ui-gutter)] pb-3">
    ${tagChips(name, id, tags, have, "$tagrow = ''; ")}
  </div></div></div>`;
}

/** What can be done to a chat: swipe buttons on a phone, the ⋮ menu with a mouse, and the preview card's menu. */
export function chatActions(name: string, row: ChatRow, hasTags: boolean, inPreview = false): RowAction[] {
  const flag = (on: boolean) => (on ? "1" : "0");
  return [
    { label: row.pinned ? "Unpin" : "Pin", icon: "bookmark", side: "leading", run: `ravel.haptic('tap'); ${action(name, "pin", { id: row.id, on: flag(!row.pinned) })}` },
    ...(hasTags && !inPreview ? [{ label: "Tag", icon: "tag" as const, run: `$tagrow = $tagrow === '${row.id}' ? '' : '${row.id}'` }] : []),
    row.hidden
      ? { label: "Restore", icon: "reply", run: action(name, "hide", { id: row.id, on: 0 }) }
      : { label: "Hide", icon: "eye", danger: true, run: `${action(name, "hide", { id: row.id, on: 1 })}${inPreview ? "; $sel = ''" : ""}` },
  ];
}

export function item(name: string, row: ChatRow, tags: Tag[], zone: string) {
  const have = tagsOf("chat", row.id);
  const flag = (on: boolean) => (on ? "1" : "0");
  const lines = row.summary || row.preview || row.firstAsk;
  const extra = row.touched.length - MAX_CHIPS;
  const tapped = `ravel.haptic('tap'); convView.wide() ? $sel = '${row.id}' : (${openChat(row.id)})`;
  const flags = `data-chat-row data-cv-hidden="${flag(row.hidden)}" data-cv-system="${flag(row.system)}" data-cv-pinned="${flag(row.pinned)}" data-cv-changed="${flag(row.touched.length > 0)}" data-cv-errored="${flag(row.errored)}" data-cv-tags=",${have.map((tag) => tag.id).join(",")}," data-show="convView.show($cq, $cf, el)"`;
  const chips = [
    ...have.map((tag) => chip({ label: tagLabel(tag), size: "sm" })),
    ...row.touched.slice(0, MAX_CHIPS).map((app) => chip({ label: app, size: "sm" })),
    extra > 0 ? chip({ label: `+${extra}`, size: "sm" }) : "",
    row.system ? badge({ label: "system", size: "sm" }) : "",
    row.errored ? badge({ label: "error", tone: "bad", size: "sm" }) : "",
  ];
  return swipeRow({
    key: `r-${row.id}`,
    attrs: flags,
    actions: chatActions(name, row, tags.length > 0),
    ask: { kind: "chat", id: row.id },
    content: html`
      <button type="button" data-on:click="${tapped}" data-class="{'is-sel': $sel === '${row.id}'}" class="cv-open block w-full text-left">
        ${listRow({ title: row.title, sub: lines || undefined, lines: 2, trail: html`<span class="${k.tiny}">${whenLabel(row.updatedAt, zone)}</span>`, children: chips.filter(Boolean).length ? chips : undefined })}
      </button>`,
    after: html`${tagPicker(name, row.id, tags, have)}<span class="conv-hay" hidden>${row.title} ${row.summary} ${row.haystack}</span>`,
  });
}

/** Pinned first, then one titled group per day range or month, each a card of rows; hidden chats last. */
export function sections(name: string, rows: ChatRow[], tags: Tag[], zone: string) {
  const order: string[] = [];
  const groups = new Map<string, ChatRow[]>();
  for (const row of rows) {
    const key = row.hidden ? "Hidden" : row.pinned ? "Pinned" : groupOf(row.startedAt, zone);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  for (const key of ["Pinned", ...groups.keys()].filter((key, index, all) => key !== "Hidden" && groups.has(key) && all.indexOf(key) === index)) order.push(key);
  if (groups.has("Hidden")) order.push("Hidden");
  return order.map((key) => html`
    <section data-show="convView.any($cq, $cf, el)">
      ${sectionLabel(key)}
      ${swipeList(groups.get(key)!.map((row) => item(name, row, tags, zone)))}
    </section>`);
}
