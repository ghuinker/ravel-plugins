import { action as post, js } from "@ravel/action.ts";
import { html } from "@ravel/html.ts";
import { action } from "@ravel/offline.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { iconButton } from "@ravel/ui/controls.ts";
import { input } from "@ravel/ui/list.ts";
import { icon } from "@ravel/ui/icons.ts";
import { menu, type MenuOption } from "@ravel/ui/menu.ts";
import { fab } from "@ravel/ui/phone.ts";
import { barMenu } from "@ravel/nav.ts";
import { richBar, richField } from "@ravel/ui/rich_field.ts";
import { maxTags, type Tag } from "@app/tags/api.ts";

const tagName = (tag: Tag) => tag.name.trim();

const openField = (name: string) => `notesView.field($_notes, $open, '${name}')`;
const startTyping = "ravelRich.richFocusEnd('note-text'); setTimeout(() => ravelRich.richFocusEnd('note-text'))";

export const saveNote = (ctx: Ctx) => action(ctx, "save", `{id: $open, body: ${openField("body")}}`);

/** The filter menu: every note, notes without a tag, one tag, and the deleted ones. A phone gets a sheet, a computer a popover; each row shows its count and a tick on the current pick. */
function filterMenu(tags: Tag[]) {
  const option = (label: string, picked: string, pick: string, count: string): MenuOption => ({
    label: html`<span class="flex w-full items-center gap-3"><span class="min-w-0 flex-1 truncate">${label}</span><span class="${k.faint}" data-text="${count}"></span><span class="w-4 ${k.accent}" data-show="${picked}" style="display: none">${icon("tick", "", 16)}</span></span>`,
    run: `${pick}; $open = ''`,
  });
  const all = "$view === 'all' && $tag === 'all'";
  const options = [
    option("All notes", all, "$view = 'all'; $tag = 'all'", "notesView.count($_notes, 'all')"),
    ...(tags.length ? [option("No tag", "$view === 'all' && $tag === 0", "$view = 'all'; $tag = 0", "notesView.tagCount($_notes, 0)")] : []),
    ...tags.map((tag) => option(tagName(tag), `$view === 'all' && $tag === ${tag.id}`, `$view = 'all'; $tag = ${tag.id}`, `notesView.tagCount($_notes, ${tag.id})`)),
    { rule: true } as MenuOption,
    option("Deleted", "$view === 'trash'", "$view = 'trash'; $tag = 'all'", "notesView.count($_notes, 'trash')"),
  ];
  const trigger = html`<span class="relative">${iconButton({ icon: "filter", kind: "round" })}<i class="absolute right-[7px] top-[7px] size-2 rounded-full bg-[var(--ui-accent)]" data-show="$view !== 'all' || $tag !== 'all'" style="display: none"></i></span>`;
  return menu({ key: "notes-filter", title: "Show", label: "Filter", trigger, options });
}

const NEW_ITEM = "{body: '', auto: '', pinned: false, trashed: false, updated: Date.now(), tags: []}";

/**
 * A new note opens beside the list (a phone shows it in place of the list) with the caret in it. It exists only in the browser until it has text,
 * so there is no action to send: the first save makes it on the server. The focus runs inside the tap, so a phone raises the keyboard.
 */
export function newNote() {
  return `ravel.haptic('tap'); $view === 'trash' && ($view = 'all'); $open = ravel.add($_notes, ${NEW_ITEM}, () => {}); ${startTyping}`;
}

/** The round new-note button on a phone. It sits outside the page section so `fixed` is against the screen. */
export function composeButtons() {
  return html`<span data-show="!$open">${fab(icon("edit", "", 22), { label: "New note", class: "md:hidden", on: newNote() })}</span>`;
}

const current = "$_notes[$open]";
const noteActions = (ctx: Ctx) => ({
  pin: `ravel.haptic('tap'); ${current}.pinned = !${current}.pinned; ${action(ctx, "pin", `{id: $open, pinned: ${current}.pinned}`)}`,
  trash: `ravel.haptic('warning'); ${current}.trashed = true; ${current}.pinned = false; ${current}.updated = Date.now(); ${action(ctx, "trash", "{id: $open}")}`,
  restore: `ravel.haptic('success'); ${current}.trashed = false; ${current}.updated = Date.now(); ${action(ctx, "restore", "{id: $open}")}`,
  erase: `ravel.haptic('error'); ${current}.gone = true; ${action(ctx, "erase", "{id: $open}")}`,
});

const searchBox = input({ bind: "q", icon: "search", look: "pill", placeholder: "Search", class: "flex-1 bg-[var(--ui-card)] shadow-[0_0_0_1px_var(--ui-line)]" });

export function leftBar(tags: Tag[]) {
  return html`
    <div class="space-y-3">
      <div class="flex items-center gap-2">
        ${searchBox}
        ${filterMenu(tags)}
        <button type="button" data-on:click="${newNote()}" aria-label="New note" title="New note" class="hidden md:block">${iconButton({ icon: "edit", kind: "round" })}</button>
      </div>
      <div data-ignore-morph data-effect="$_build; $tag; ravel.html(el, notesView.listHTML($_notes, $view, $q, $open, undefined, $tag))"></div>
    </div>`;
}

/** The note's tags as one pill that opens a list where each tag toggles on or off (up to the limit). It shows when the note has tags, or while the list is open. */
function tagMenu(ctx: Ctx, tags: Tag[]) {
  const max = maxTags();
  const toggle = (tagId: number) =>
    `const now = notesView.toggleTag($_notes, $open, ${tagId}, el.querySelector('[data-label]').textContent.trim(), ${max}); now === 'full' ? ravel.haptic('warning') : (ravel.haptic('select'), ${post(ctx, "setTag", { id: js("$open"), tag: tagId, on: js("now === 'on' ? 1 : 0") })})`;
  const row = (label: string, picked: string, run: string) => html`
    <button type="button" data-on:click="${run}" class="flex min-h-[44px] w-full items-center gap-2 px-4 text-left ${k.small} hover:bg-[var(--ui-wash)]">
      <span data-label class="min-w-0 flex-1 truncate">${label}</span><span class="${k.accent}" data-show="${picked}" style="display: none">${icon("tick", "", 16)}</span>
    </button>`;
  const none = `ravel.haptic('select'); notesView.toggleTag($_notes, $open, 0, '', 0); ${post(ctx, "setTag", { id: js("$open"), tag: 0, on: 0 })}`;
  return html`
    <div class="notes-meta relative" data-show="$tagmenu || !notesView.noTags($_notes, $open)" style="display: none" data-on:click__outside="$tagmenu = false">
      <button type="button" data-on:click="ravel.haptic('tap'); $tagmenu = !$tagmenu" aria-label="Tags" class="flex h-[26px] max-w-full items-center gap-1.5 rounded-[var(--ui-pill-r,9999px)] bg-[var(--ui-accent-soft)] px-3 text-[12px] font-medium text-[var(--ui-accent)]">
        ${icon("tag", "", 12)}<span class="truncate" data-text="notesView.tagValue($_notes, $open)"></span>
      </button>
      <div class="absolute right-0 top-full z-30 mt-2 w-64 max-h-[60vh] overflow-y-auto ${k.card} ${k.divide} ${k.ink}" data-show="$tagmenu" style="display: none">
        ${row("No tag", "notesView.noTags($_notes, $open)", none)}
        ${tags.map((tag) => row(tagName(tag), `notesView.hasTag($_notes, $open, ${tag.id})`, toggle(tag.id)))}
      </div>
    </div>`;
}

/** The ⋮ menu: the only control a note shows while it is being read. */
function moreMenu(ctx: Ctx, tags: Tag[], ownPage: boolean) {
  const act = noteActions(ctx);
  // On a note's own page in a browser there's no sheet to close: show the list in place.
  const leave = ownPage ? (ctx.client === "ios" ? "; ravel.close()" : "; $open = ''; history.pushState(null, '', '/notes')") : "; $open = ''";
  const trashed = openField("trashed");
  const kebab = (key: string, shown: string, options: MenuOption[]) =>
    html`<div data-show="${shown}" style="display: none">${menu({ key, options, title: "Note", label: "Note options" })}</div>`;
  const pinOption: MenuOption = { label: "Pin / unpin", icon: "bookmark", run: act.pin };
  const tagOption: MenuOption[] = tags.length ? [{ label: "Tags", icon: "tag", run: "setTimeout(() => $tagmenu = true)" }] : [];
  const deleteOption: MenuOption = { label: "Delete", icon: "trash", danger: true, run: `${act.trash}${leave}` };
  const resetOption: MenuOption = { label: "Reset checklist", icon: "reply", run: `ravel.haptic('success'); notesView.resetChecks($_notes, $open); ${saveNote(ctx)}` };
  const titleOption: MenuOption = { label: "Add title", icon: "edit", run: `ravel.haptic('tap'); notesView.addTitle($_notes, $open); setTimeout(() => ravelRich.richFocus('note-text'))` };
  const variants = [false, true].flatMap((long) => [false, true].map((list) => {
    const shown = `!${trashed} && ${long ? "" : "!"}notesView.longFirst($_notes, $open) && ${list ? "" : "!"}notesView.isChecklist($_notes, $open)`;
    return kebab(`note-menu${long ? "-long" : ""}${list ? "-list" : ""}`, shown, [...(list ? [resetOption] : []), ...(long ? [titleOption] : []), pinOption, ...tagOption, deleteOption]);
  }));
  return html`
    ${variants}
    ${kebab("note-menu-trash", trashed, [
      { label: "Restore", icon: "reply", run: `${act.restore}${leave}` },
      { label: "Delete forever", icon: "close", danger: true, run: `${act.erase}${leave}` },
    ])}`;
}

/** The same actions as the ⋮ menu, in the native bar of a note's own page in the app. */
export function appMenu(ctx: Ctx) {
  const act = noteActions(ctx);
  const trashed = openField("trashed");
  const live = `!${trashed}`;
  const list = `${live} && notesView.isChecklist($_notes, $open)`;
  const long = `${live} && notesView.longFirst($_notes, $open)`;
  const leave = "; ravel.close()";
  return barMenu({ label: "Note options", icon: "ellipsis-horizontal" },
    { label: "Reset checklist", icon: "arrow-uturn-left", show: list, on: `ravel.haptic('success'); notesView.resetChecks($_notes, $open); ${saveNote(ctx)}` },
    { label: "Add title", icon: "pencil-square", show: long, on: `ravel.haptic('tap'); notesView.addTitle($_notes, $open); setTimeout(() => ravelRich.richFocus('note-text'))` },
    { label: "Pin / unpin", icon: "bookmark", show: live, on: act.pin },
    { label: "Delete", icon: "trash", destructive: true, show: live, on: `${act.trash}${leave}` },
    { label: "Restore", icon: "arrow-uturn-left", show: trashed, on: `${act.restore}${leave}` },
    { label: "Delete forever", icon: "x-mark", destructive: true, show: trashed, on: `${act.erase}${leave}` },
  );
}

/**
 * The open note, like Apple Notes: one text whose first line is the title. Reading it shows only the text and a ⋮ menu; focusing the text (a tap anywhere on the page)
 * brings in the formatting bar (`$rf`), and leaving it takes it away again.
 */
export function editor(ctx: Ctx, tags: Tag[], ownPage: boolean) {
  const save = saveNote(ctx);
  const trashed = openField("trashed");
  const appPage = ownPage && ctx.client === "ios"; // the native bar holds the options and the keyboard bar holds Done
  const attrs = `data-attr:data-long="notesView.longFirst($_notes, $open) ? '' : null" data-on:rich-change__debounce.600ms="${save}"`;
  return html`
    <div class="hidden h-64 items-center justify-center ${k.mute} md:flex" data-show="!$open">Select a note</div>
    <div hidden data-effect="const left = notesView.leaving($_notes, $open); left && ${action(ctx, "discard", "{id: left}")}"></div>
    <div class="notes-editor${ownPage ? (ctx.client === "ios" ? " notes-own notes-app" : " notes-own") : ""}" data-class="{'notes-closed': !$open, 'is-editing': $rf, 'tag-open': $tagmenu, 'is-trashed': ${trashed}}">
      ${appPage ? "" : html`<div class="notes-top">
        ${ownPage ? "" : html`<button type="button" data-on:click="ravel.haptic('tap'); $open = ''" class="notes-back md:hidden" aria-label="Back to notes">${icon("chevronLeft", "", 20)}<span>Notes</span></button>`}
        <div class="flex-1"></div>
        <button type="button" class="notes-done md:hidden" data-show="$rf" style="display: none" data-on:pointerdown="evt.preventDefault()" data-on:click="ravel.haptic('tap'); document.activeElement?.blur()">Done</button>
        <div data-show="$rf || $tagmenu || ${trashed}" style="display: none" data-on:pointerdown="evt.preventDefault()">${moreMenu(ctx, tags, ownPage)}</div>
      </div>`}
      <div class="notes-info">
        <div class="notes-date ${k.mute}" data-text="notesView.editedAt($_notes, $open)"></div>
        ${tagMenu(ctx, tags)}
      </div>
      <div class="notes-doc" data-ignore-morph data-on:click="evt.target === el && ravelRich.richFocusEnd('note-text')">
        ${richField({
          id: "note-text",
          title: true,
          placeholder: "Title",
          text: `$_build, ${openField("body")}`,
          key: "$open",
          editable: `!(${trashed})`,
          onChange: "notesView.edit($_notes, $open, 'body', evt.detail.md)",
          onBlur: save,
          attrs,
        })}
      </div>
      ${richBar("note-text")}
    </div>`;
}
