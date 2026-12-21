import { action as post, js } from "@ravel/action.ts";
import { html, raw } from "@ravel/html.ts";
import { barButton, hideKeyboard, keyboardBar } from "@ravel/nav.ts";
import { action, add } from "@ravel/offline.ts";
import type { Ctx } from "@ravel/types.ts";
import { k } from "@ravel/ui/base.ts";
import { button, iconButton } from "@ravel/ui/controls.ts";
import { icon } from "@ravel/ui/icons.ts";
import { input } from "@ravel/ui/list.ts";
import { menu, type MenuOption } from "@ravel/ui/menu.ts";
import { fab } from "@ravel/ui/phone.ts";
import { richBar, richField } from "@ravel/ui/rich_field.ts";
import { isDormant, listTags, maxTags, recentTags } from "@app/tags/api.ts";

const PRIORITIES = [[0, "Low"], [1, "Normal"], [2, "High"]];
const QUICK_DATES = [["Today", "today"], ["Tomorrow", "tomorrow"], ["This week", "this week"], ["Next week", "next week"], ["Do soon", "soon"], ["Someday", "someday"]];
const REPEAT_SUGGESTIONS = ["every day", "every weekday", "every Mon", "every week", "every 2 weeks", "every month"];

const openField = (name: string) => `tasksView.field($_tasks, $open, '${name}')`;
const edit = (name: string, value: string) => `tasksView.edit($_tasks, $open, '${name}', ${value})`;
const TAGS_SHOWN = 5;
const saveOpen = "tasksView.save($open)";
const focus = (id: string) => `setTimeout(() => document.getElementById('${id}').focus())`;
const pick = (on: string) => `data-class="{'is-on': ${on}}"`;
const PICK = "task-pick";

export function addForm(ctx: Ctx) {
  const entry = add(ctx, "_tasks", "add", "entry");
  const entries = "const entries = tasksView.parseLines($task.trim() || ($newPhotos.length ? 'Photo' : '')).map((entry, at) => tasksView.withPhotos(tasksView.withExtras(entry, $newDue, $newTags), at ? [] : $newPhotos))";
  const clear = "$task = ''; $newDue = ''; $newTags = []; $newPhotos = []";
  const busy = "if ($newUploading) return ravel.haptic('warning')";
  const submit = [
    busy,
    "($task.trim() || $newPhotos.length) && ravel.haptic('success')",
    entries,
    `entries.forEach((entry) => ${entry})`,
    clear,
    "matchMedia('(pointer: coarse)').matches && document.getElementById('task-new').blur()",
  ].join("; ");
  const more = [
    busy,
    "ravel.haptic('tap')",
    entries,
    "const first = entries[0] ?? {body: 'New task', done: false}",
    `const id = ${add(ctx, "_tasks", "add", "first")}`,
    `${clear}; $newFocus = false; $adding = false; $open = id`,
    "const task = tasksView.openTask(id)",
    "task && @get('/_s/' + task)",
  ].join("; ");
  const enter = `if (evt.key === 'Enter' && !evt.shiftKey && !matchMedia('(pointer: coarse)').matches) { evt.preventDefault(); ${submit} }`;
  const dateChip = (label: string, words: string) => {
    const picked = `$newDue === tasksView.quickDue('${words}')`;
    return html`<button data-on:click="ravel.haptic('select'); $newDue = tasksView.quickDue('${words}', $newDue)" ${raw(pick(picked))} class="${PICK}">${label}</button>`;
  };
  const tagChip = (tag: { id: number; emoji: string; name: string }) => {
    const picked = `$newTags.some((tag) => tag.id === ${tag.id})`;
    return html`<button data-on:click="ravel.haptic('select'); $newTags = tasksView.toggled($newTags, {id: ${tag.id}, label: el.textContent.trim()}, ${max})" ${raw(pick(picked))} class="${PICK}">${tag.name.trim()}</button>`;
  };
  const tags = recentTags(3);
  const max = maxTags();
  return html`
    <div class="task-newwrap" data-class="{'task-collapsed': !$adding}">
      <div class="task-newrow ${k.card} cursor-text px-[var(--ui-gutter)] py-[10px]" data-on:click="${focus("task-new")}">
        <div class="flex items-center gap-3">
          <span class="task-check task-check-off" aria-hidden="true"></span>
          <textarea id="task-new" data-bind:task rows="1" placeholder="New task" data-on:keydown="${enter}" data-on:focus="$newFocus = true; $newPicking = false"
            data-on:blur="$task.trim() || $newDue || $newTags.length || $newPhotos.length || $newPicking || $newUploading || ($newFocus = false, $adding = false)" aria-label="New task"
            class="task-textarea ${k.body} ${k.ink} min-w-0 flex-1 resize-none self-center bg-transparent outline-none [field-sizing:content] max-h-40"></textarea>
        </div>
        <div class="task-expand" data-class="{'is-open': $newFocus}">
          <div>
            <div class="flex flex-wrap gap-2 pl-9 pt-3" data-on:mousedown="evt.preventDefault()">
              ${dateChip("Today", "today")}${dateChip("Tomorrow", "tomorrow")}${dateChip("Next week", "next week")}
              ${tags.map(tagChip)}
              ${newPhotoPicker(ctx)}
              <button data-on:click="${more}" class="${PICK}">More…</button>
            </div>
            <div class="task-photos pl-9 pt-3" data-effect="el.innerHTML = tasksView.pendingPhotos($newPhotos)"></div>
          </div>
        </div>
      </div>
      <div class="hidden">${keyboardBar({ for: "#task-new", leading: [hideKeyboard()], trailing: [barButton({ label: "Add task", icon: "arrow-up", on: submit, prominent: true })] },
        barButton({ label: "Today", icon: "sun", on: "ravel.haptic('select'); $newDue = tasksView.quickDue('today', $newDue)", checked: "$newDue === tasksView.quickDue('today')" }),
        barButton({ label: "Tomorrow", icon: "calendar", on: "ravel.haptic('select'); $newDue = tasksView.quickDue('tomorrow', $newDue)", checked: "$newDue === tasksView.quickDue('tomorrow')" }),
        photoButton("task-new-photo"))}</div>
      <div class="px-1 pt-1.5 ${k.small} ${k.mute}" style="display: none" data-show="tasksView.hint($task)" data-text="tasksView.hint($task)"></div>
    </div>`;
}

const photoButton = (input: string) => barButton({ label: "Add photo", icon: "photo", on: `ravel.haptic('tap'); document.getElementById('${input}').click()` });

const inToolbarOnIos = (ctx: Ctx) => (ctx.client === "ios" ? raw(' style="display: none"') : "");

function newPhotoPicker(ctx: Ctx) {
  const upload = "$newUploading = true; $newPicking = false; tasksView.upload(el, $newPhotos.length).then((paths) => { $newPhotos = [...$newPhotos, ...paths]; $newUploading = false; $newFocus = true; $adding = true })";
  return html`<label class="${PICK} task-photo-pick"${inToolbarOnIos(ctx)}>${icon("image", "", 15)}<span data-text="$newUploading ? 'Adding…' : 'Photo'">Photo</span>
    <input id="task-new-photo" type="file" accept="image/*" multiple class="sr-only" data-on:click="$newPicking = true" data-on:change="${upload}" />
  </label>`;
}

/** The round + on a phone. The new-task field stays collapsed rather than display:none so the focus can raise the keyboard. */
export const addButton = () =>
  fab(icon("plus", "", 22), { label: "New task", class: "md:hidden", on: "ravel.haptic('tap'); document.getElementById('task-new').focus({preventScroll: true}); $adding = true; scrollTo({top: 0, behavior: 'smooth'})" });

const row = (label: string, value: string, key: string) => {
  const open = `$sec === '${key}'`;
  return html`<button data-on:click="ravel.haptic('tap'); $sec = ${open} ? '' : '${key}'" class="flex min-h-[var(--ui-row)] w-full items-center gap-3 px-[var(--ui-gutter)] text-left">
    <span class="${k.body} ${k.ink} flex-1">${label}</span>
    <span class="min-w-0 truncate ${k.body} ${k.mute}" data-text="${value}"></span>
    <span class="${k.faint} transition-transform" data-class="{'rotate-90': ${open}}">${icon("chevronRight", "", 14)}</span>
  </button>`;
};

const panel = (key: string, body: unknown) => html`<div class="task-expand" data-class="{'is-open': $sec === '${key}'}"><div><div class="px-[var(--ui-gutter)] pb-3.5">${body}</div></div></div>`;

/** Date and repeat as two rows, each showing its value; a tap slides that one's options open underneath (`$sec`). */
function whenRows() {
  const setDate = `ravel.haptic('select'); ${edit("due", "el.value")}; ${saveOpen}`;
  const setSoft = `ravel.haptic('select'); ${edit("soft", "el.checked")}; ${saveOpen}`;
  const repeat = `tasksView.setRepeat($_tasks, $open, el.value) || (el.value = tasksView.repeatInput($_tasks, $open))`;
  return [
    row("Date", "tasksView.dateValue($_tasks, $open)", "date"),
    panel("date", html`<div class="space-y-3">
        <div class="flex items-center justify-between gap-3">
          <input type="date" aria-label="Date" data-on:change="${setDate}" data-effect="el.value = ${openField("due")} ?? ''" class="task-field ${k.body}" />
          <label class="flex items-center gap-2 ${k.small} ${k.mute}">By
            <input type="checkbox" class="task-switch" aria-label="By (soft deadline)" data-on:change="${setSoft}" data-effect="el.checked = ${openField("soft")} === true" />
          </label>
        </div>
        <div class="flex flex-wrap gap-2">
          ${QUICK_DATES.map(([label, words]) => html`<button data-on:click="ravel.haptic('tap'); tasksView.moveTo($_tasks, $open, '${words}')" class="${PICK}">${label}</button>`)}
        </div>
      </div>`),
    row("Repeat", "tasksView.repeatValue($_tasks, $open)", "repeat"),
    panel("repeat", html`<div class="space-y-3">
        <input list="task-repeats" aria-label="Repeat" placeholder="Repeat: every Mon, every 2 weeks…" data-on:change="${repeat}" data-effect="el.value = tasksView.repeatInput($_tasks, $open)" class="task-field w-full ${k.body}" />
        <datalist id="task-repeats">${REPEAT_SUGGESTIONS.map((suggestion) => html`<option value="${suggestion}"></option>`)}</datalist>
        <div class="flex flex-wrap gap-2">
          <button data-on:click="ravel.haptic('tap'); tasksView.setRepeat($_tasks, $open, '')" class="${PICK}">Never</button>
          ${REPEAT_SUGGESTIONS.map((suggestion) => html`<button data-on:click="ravel.haptic('tap'); tasksView.setRepeat($_tasks, $open, '${suggestion}')" class="${PICK}">${suggestion}</button>`)}
        </div>
      </div>`),
  ];
}

function priorityButtons() {
  return html`
    <div class="task-segment" role="group" aria-label="Priority">
      ${PRIORITIES.map(([level, label]) => {
        const picked = `${openField("priority")} === ${level}`;
        return html`<button data-on:click="ravel.haptic('select'); ${edit("priority", String(level))}; ${saveOpen}" ${raw(pick(picked))} class="${k.small}">${label}</button>`;
      })}
    </div>`;
}

function notesEditor(ctx: Ctx) {
  const addSubtask = `evt.key === 'Enter' && (evt.preventDefault(), tasksView.addSubtask($_tasks, $open, el.value), el.value = '')`;
  return html`
    <div class="space-y-2">
      <input id="task-subtask" placeholder="+ Add subtask" data-on:keydown="${addSubtask}" class="w-full bg-transparent py-1 ${k.small} ${k.ink} outline-none" />
      <label class="flex cursor-pointer items-center gap-2 py-1 ${k.small} ${k.mute}"${inToolbarOnIos(ctx)}>${icon("image", "", 16)}Add photo
        <input id="task-photo" type="file" accept="image/*" multiple class="sr-only" data-on:change="tasksView.attachPhotos($_tasks, $open, el)" />
      </label>
      <div class="hidden">${keyboardBar({ for: "#task-title, #task-subtask", leading: [hideKeyboard()] }, photoButton("task-photo"))}</div>
      <div class="pt-3"><span class="${k.tiny} font-semibold uppercase tracking-[.04em] ${k.faint}">Notes</span></div>
      <div data-ignore-morph>
        ${richField({ id: "task-notes", placeholder: "Notes and subtasks", text: `${openField("notes")} ?? ''`, key: "$open", onChange: "tasksView.setNotes($_tasks, $open, evt.detail.md, evt.detail.toggled)", onBlur: saveOpen, class: "task-notes", attrs: `data-on:rich-change__debounce.600ms="${saveOpen}" data-on:click="const box = evt.target.closest('.rich-img-x')?.parentElement; box && tasksView.removeNotePhoto($_tasks, $open, box)"` })}
      </div>
      ${richBar("task-notes")}
    </div>`;
}

/** Photos added before pictures went inline in the notes: shown as thumbnails while the task still has any, and removable. New pictures go into the notes. */
function photoCard() {
  return html`
    <div class="${k.card} px-[var(--ui-gutter)] py-3.5" data-ignore-morph style="display: none" data-show="tasksView.photos($_tasks, $open) !== ''">
      <div class="task-photos" data-effect="el.innerHTML = tasksView.photos($_tasks, $open)"></div>
    </div>`;
}

/** One chip per tag, plus "None". The label comes from the button's own text, never from an attribute. */
function tagPanel(ctx: Ctx, tags: ReturnType<typeof listTags>) {
  const max = maxTags();
  const choose = (tagId: number | string) =>
    `const now = tasksView.toggleTag($_tasks, $open, ${tagId}, el.textContent.trim(), ${max}); now === 'full' ? ravel.haptic('warning') : (ravel.haptic('select'), ${post(ctx, "setTag", { id: js("$open"), tag: tagId, on: js("now === 'on' ? 1 : 0") })})`;
  const chip = (tagId: number, label: string, extra = false) => {
    const picked = tagId ? `tasksView.hasTag($_tasks, $open, ${tagId})` : "tasksView.noTags($_tasks, $open)";
    const hide = extra ? ` style="display: none" data-show="$tagsAll || ${picked}"` : "";
    return html`<button data-on:click="${choose(tagId)}" ${raw(pick(picked))} class="${PICK}"${raw(hide)}>${label}</button>`;
  };
  return html`
    <div class="flex flex-wrap gap-2">
      ${chip(0, "None")}
      ${tags.map((tag, n) => chip(tag.id, tag.name.trim(), n >= TAGS_SHOWN))}
      ${tags.length > TAGS_SHOWN ? html`<button data-on:click="ravel.haptic('tap'); $tagsAll = !$tagsAll" class="${PICK} ${k.accent}" data-text="$tagsAll ? 'Show less' : 'Show more'"></button>` : ""}
    </div>`;
}

/** Search box and one entry per tag. Only the page's own list uses it; the filter lives in `$fp` and `$q`. */
export function filterBar() {
  const tags = listTags();
  const live = tags.filter((tag) => !isDormant(tag));
  const sleeping = tags.filter(isDormant);
  const entry = (value: number | string, label: string) => {
    const shown = typeof value === "string" ? `'${value}'` : value;
    return html`<button data-on:click="ravel.haptic('select'); $fp = ${shown}" ${raw(pick(`$fp === ${shown}`))} class="task-filter ${k.body} ${k.ink}">${label}</button>`;
  };
  const choice = (value: number | string, label: string): MenuOption => ({ label, run: `$fp = ${typeof value === "string" ? `'${value}'` : value}` });
  const options: MenuOption[] = [choice("all", "All"), choice(0, "No tag"), ...live.map((tag) => choice(tag.id, tag.name.trim())),
    ...(sleeping.length ? [{ heading: "More" } as MenuOption, ...sleeping.map((tag) => choice(tag.id, tag.name.trim()))] : [])];
  return html`
    <aside data-filter class="space-y-3 md:sticky md:top-4">
      <div class="flex items-center gap-2">
        ${input({ bind: "q", icon: "search", look: "pill", placeholder: "Search", class: "flex-1 bg-[var(--ui-card)] shadow-[0_0_0_1px_var(--ui-line)]" })}
        ${tags.length ? html`<div class="md:hidden">${menu({ key: "task-filter", title: "Filter by tag", label: "Filter by tag", options, align: "right", trigger: iconButton({ icon: "filter", kind: "round" }) })}</div>` : ""}
      </div>
      ${tags.length
        ? html`<div class="${k.card} hidden overflow-hidden py-1 md:block">
          ${entry("all", "All")}${entry(0, "No tag")}
          ${live.map((tag) => entry(tag.id, tag.name.trim()))}
          ${sleeping.length ? html`<details class="group" data-effect="$fp; if ($fp !== 'all') el.open = el.open || ${JSON.stringify(sleeping.map((tag) => tag.id))}.includes($fp)">
            <summary class="task-filter flex cursor-pointer list-none items-center justify-between ${k.body} ${k.mute}" data-on:click="ravel.haptic('tap')">More<span class="transition-transform group-open:rotate-90">${icon("chevronRight", "", 14)}</span></summary>
            ${sleeping.map((tag) => entry(tag.id, tag.name.trim()))}
          </details>` : ""}
        </div>`
        : ""}
    </aside>`;
}

/** The list page's own posts for tasks changed from a row. */
export function saveListeners(ctx: Ctx) {
  return html`
    <div data-on:task-tick__window="${post(ctx, "tickLinkedTask", { id: js("evt.detail.id") })}"></div>
    <div data-on:task-remove__window="${action(ctx, "remove", "{id: evt.detail.id}")}"></div>
    <div data-on:task-save__window="${action(ctx, "save", "tasksView.payload($_tasks, evt.detail.id)")}"></div>`;
}

/** The task editor, shown in a sheet: the title and notes in one card, then a details card (date and repeat, priority, tags). On a wide screen the details sit beside the notes. It's bound to `$open`, so a re-render without the query keeps showing the same task. */
export function editor(ctx: Ctx) {
  const remove = `ravel.haptic('warning'); $_tasks[$open].gone = true; ${action(ctx, "remove", "{id: $open}")}; dispatchEvent(new CustomEvent('task-removed', {detail: {id: $open}})); ravel.close()`;
  const tags = listTags();
  const label = (text: string) => html`<div class="task-label">${text}</div>`;
  return html`
    <div class="task-editor">
      <div class="task-main">
      <div class="task-card ${k.card} space-y-2 px-5 py-4" data-ignore-morph>
        <textarea id="task-title" rows="1" placeholder="Task" data-effect="el.value = ${openField("body")} ?? ''; tasksView.fit(el)"
          data-on:input="tasksView.fit(el); ${edit("body", "el.value")}" data-on:input__debounce.600ms="${saveOpen}" data-on:blur="${saveOpen}"
          data-on:keydown="if (evt.key === 'Enter') { evt.preventDefault(); el.blur() }"
          class="block w-full resize-none overflow-hidden bg-transparent min-h-[1.7em] text-[24px] leading-[1.35] font-semibold ${k.ink} outline-none"></textarea>
        ${notesEditor(ctx)}
      </div>
      ${photoCard()}
      </div>
      <div class="task-side">
      <div class="${k.card} ${k.divide} overflow-hidden">
        <div>${whenRows()}</div>
        <div class="space-y-2 px-[var(--ui-gutter)] py-3.5">${label("Priority")}${priorityButtons()}</div>
        ${tags.length ? html`<div class="space-y-2 px-[var(--ui-gutter)] py-3.5">${label("Tags")}${tagPanel(ctx, tags)}</div>` : ""}
      </div>
      <button data-on:click="${remove}" class="block w-full">${button({ kind: "outline", tone: "bad", label: "Delete task", block: true, size: "lg" })}</button>
      </div>
    </div>`;
}
