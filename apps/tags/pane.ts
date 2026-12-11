import { action, argNumber, argText, js, signalText } from "@ravel/action.ts";
import { styles } from "@ravel/client.ts";
import { html } from "@ravel/html.ts";
import { k } from "@ravel/ui/base.ts";
import { button } from "@ravel/ui/controls.ts";
import { icon as glyph } from "@ravel/ui/icons.ts";
import { group } from "@ravel/ui/list.ts";
import { swatchDot } from "@ravel/ui/pickers.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import type { Ctx } from "@ravel/types.ts";
import { addTag, deleteTag, getTag, linksIn, listTags, mergeTags, renameTag, setEmoji, setHue, setPinned, isDormant } from "./db.ts";
import { queueSweep } from "./queue.ts";
import { EMOJIS, tagLabel } from "./tags.ts";
import { initialValues, saveSetting as save, settingsPanel } from "@app/settings/api.ts";
import { settings } from "./settings.ts";


// The Tags section of /settings: rename, recolor, merge and delete the tags that Claude files things under.
const NAME_MAX = 40;
const HUE_MAX = 359;
const DEFAULT_HUE = 260;

const tagId = (ctx: Ctx) => {
  const id = argNumber(ctx, "id");
  return Number.isInteger(id) && getTag(id) ? id : 0;
};
const hueOf = (value: unknown) => Math.min(Math.max(Math.round(Number(value)), 0), HUE_MAX);

export function rename(ctx: Ctx) {
  const id = tagId(ctx);
  const tag = id ? getTag(id) : undefined;
  const name = signalText(ctx, `tagname${id}`).slice(0, NAME_MAX);
  if (tag && name) renameTag(id, name);
}

export function recolor(ctx: Ctx) {
  const id = tagId(ctx);
  const hue = hueOf(ctx.signals[`taghue${id}`]);
  if (id && Number.isFinite(hue)) setHue(id, hue);
}

export function icon(ctx: Ctx) {
  const id = tagId(ctx);
  const emoji = argText(ctx, "emoji");
  if (id && EMOJIS.includes(emoji)) setEmoji(id, emoji);
}

export function pin(ctx: Ctx) {
  const id = tagId(ctx);
  if (id) setPinned(id, ctx.query.get("on") === "1");
}

export function merge(ctx: Ctx) {
  const id = tagId(ctx);
  const into = Number(ctx.signals[`tagmerge${id}`]);
  if (id && Number.isInteger(into) && getTag(into)) mergeTags(id, into);
  ctx.signals[`tagmerge${id}`] = "";
}

export function remove(ctx: Ctx) {
  const id = tagId(ctx);
  if (id) deleteTag(id);
}

export function add(ctx: Ctx) {
  const name = String(ctx.signals.newtag ?? "").trim().slice(0, NAME_MAX);
  if (!name) return;
  addTag({ name, emoji: EMOJIS[listTags().length % EMOJIS.length], hue: (DEFAULT_HUE + listTags().length * 47) % 360 });
  ctx.signals.newtag = "";
  void queueSweep(5_000); // a new tag may be where old loose items belong
}


// One tag is a row in a rounded group (colour dot, name, item count); tapping it slides its details open: rename, color, pin, merge, delete.
function row(ctx: Ctx, tag: ReturnType<typeof listTags>[number], others: typeof tag[]) {
  const count = linksIn(tag.id).length;
  return html`
    <details class="group" data-signals="${JSON.stringify({ [`tagname${tag.id}`]: tag.name, [`taghue${tag.id}`]: tag.hue, [`tagmerge${tag.id}`]: "" })}">
      <summary class="flex min-h-[var(--ui-row,52px)] cursor-pointer list-none items-center gap-3 px-[var(--ui-gutter,16px)] hover:bg-[var(--ui-wash)]" data-on:click="ravel.haptic('tap')">
        ${swatchDot(`hsl(${tag.hue} 85% 62%)`, 12)}
        <span class="min-w-0 flex-1 truncate ${k.body} font-medium ${k.ink}">${tag.name}</span>
        <span class="shrink-0 ${k.small} ${k.mute}">${isDormant(tag) ? "dormant · " : ""}${count}</span>
        <span class="${k.faint} transition-transform group-open:rotate-90">${glyph("chevronRight", "", 14)}</span>
      </summary>
      <div class="space-y-3 px-[var(--ui-gutter,16px)] pb-4">
        <input data-bind:tagname${tag.id} maxlength="${NAME_MAX}" aria-label="Tag name" data-on:change="${action(ctx, "rename", { id: tag.id })}" class="tg-field w-full font-semibold ${k.body}" />
        <label class="flex items-center gap-3 ${k.small} ${k.mute}">Color
          <input type="range" min="0" max="${HUE_MAX}" data-bind:taghue${tag.id} data-on:change="${action(ctx, "recolor", { id: tag.id })}" class="tg-hue flex-1" />
        </label>
        <label class="flex items-center justify-between gap-3 ${k.body} ${k.ink}">Pin to the top
          <input type="checkbox" class="tg-switch" ${tag.pinned ? "checked" : ""} aria-label="Pin to the top" data-on:change="ravel.haptic('select'); ${action(ctx, "pin", { id: tag.id, on: js("el.checked ? 1 : 0") })}" />
        </label>
        <div class="flex flex-wrap items-center gap-2">
          ${others.length ? html`<select data-bind:tagmerge${tag.id} aria-label="Merge into" data-on:change="$tagmerge${tag.id} && confirm('Merge this tag into the one you picked?') ? ${action(ctx, "merge", { id: tag.id })} : $tagmerge${tag.id} = ''" class="tg-field ${k.small}">
            <option value="">Merge into…</option>
            ${others.map((other) => html`<option value="${other.id}">${tagLabel(other)}</option>`)}
          </select>` : ""}
          <button type="button" data-on:click="confirm('Delete this tag? Its items stay, just untagged.') && (ravel.haptic('warning'), ${action(ctx, "remove", { id: tag.id })})" class="ml-auto ${k.small} font-medium ${k.bad}">Delete</button>
        </div>
      </div>
    </details>`;
}

export default (ctx: Ctx) => {
  const tags = listTags();
  return html`
    ${styles(import.meta.resolve("./tags.css"))}
    <div class="space-y-4" data-signals="${JSON.stringify({ newtag: "", ...initialValues(settings) })}">
      ${tags.length ? group(tags.map((tag) => row(ctx, tag, tags.filter((other) => other.id !== tag.id))))
        : emptyCard({ title: "No tags yet", text: "Add one, or Claude will suggest some overnight.", icon: "tag" })}
      <form data-on:submit__prevent="ravel.haptic('success'); ${action(ctx, "add")}" class="flex gap-2">
        <input data-bind:newtag maxlength="${NAME_MAX}" placeholder="New tag…" aria-label="New tag" class="tg-field tg-pill min-w-0 flex-1 ${k.body}" />
        <button class="border-0 bg-transparent p-0">${button({ kind: "primary", label: "Add", icon: "plus" })}</button>
      </form>
      ${settingsPanel(ctx, settings, "Limits")}
    </div>`;
};

export const actions = { add, icon, merge, pin, recolor, remove, rename, save };
