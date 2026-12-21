// The task list in the browser (bundled by tasks.client.ts as `tasksView`): rendering, checking, editing the open task and
// parsing what was typed. `splitLines` also runs on the server (triage.ts).
import { SOON_DAYS, UPCOMING_DAYS, addDays, dueLabel, firstDue, nextDue, parseDate, parseRepeat, parseTask, repeatText, today } from "./dates.ts";
import { raw } from "@ravel/html.ts";
import { k } from "@ravel/ui/base.ts";
import { badge } from "@ravel/ui/controls.ts";
import { sectionLabel } from "@ravel/ui/list.ts";
import { escapeHtml, renderInline } from "@ravel/ui/rich_markdown.ts";
import { swipeList, swipeRow, type RowAction } from "@ravel/ui/swipe.ts";
import { itemHasTag, itemNoTags, matchesTag, type PickedTag, pickTag, toggledTags } from "../../lib/tag-pick.ts";

/** A task as the page holds it in `$_tasks` (see `toItem` in index.ts). */
export type TaskItem = {
  body: string;
  done: boolean;
  due: string;
  soft: boolean;
  repeat: string;
  priority: number;
  notes: string;
  lane: string;
  auto: boolean;
  created: number;
  updated: number;
  tags?: PickedTag[];
  images?: string[];
  plan?: string;
  planHref?: string;
  source?: string;
  href?: string;
  tick?: boolean;
  gone?: boolean;
};
export type Tasks = Record<string, TaskItem>;
type Entry = [string, TaskItem];
export type NewTask = Omit<TaskItem, "tags" | "gone"> & { tags?: PickedTag[] };
type Filter = { tag?: string | number; query?: string };

const ID = /^[a-z][a-z0-9]*$/;
const SUBTASK = /^\s*[-*+]\s+\[( |x|X)\]\s/;
const LIST_MARKER = /^\s*(?:[-*•]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/;
const HEADER_LINE = /^(?:to-?do(?: list)?|to do|tasks?)\s*:?\s*$/i;
const HEADER_PREFIX = /^to-?do\s*:\s*/i;
const SUBTASK_INDENT = 2;
const LOW = 0;
const NORMAL = 1;
const HIGH = 2;
const SECTIONS = [["unsorted", "Unsorted"], ["priority", "High priority"], ["overdue", "Overdue"], ["today", "Today"], ["week", "Upcoming"], ["someday", "Someday"], ["done", "Done"]];
const TODAY_EMPTY = "Nothing due today. Add something with a date, or look below.";

/** A field of the open task, or undefined. Reading $_tasks[id] for a missing id would create it. */
export function field<K extends keyof TaskItem>(tasks: Tasks, open: string, name: K): TaskItem[K] | undefined {
  Object.keys(tasks);
  if (!open || !Object.hasOwn(tasks, open) || tasks[open].gone) return undefined;
  return tasks[open][name];
}

export function edit<K extends keyof TaskItem>(tasks: Tasks, open: string, name: K, value: TaskItem[K]) {
  if (field(tasks, open, name) === undefined || tasks[open][name] === value) return;
  tasks[open][name] = value;
  tasks[open].updated = Date.now();
}

// Browser code can't find the folder Task is installed in, so the page passes the editor's ref (`data-task` on its script tag).
let taskRef = "";
export const setTaskRef = (ref: string) => void (taskRef = ref);

/** Opens a task in the editor sheet. The slot id is the server's (`slotId` in the SDK: FNV-1a over `id=<id>&`), so the fetched fragment lands in the sheet. */
export function openTask(id: string) {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(`id=${id}&`)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  const slot = `slot-${taskRef.replaceAll("/", "-")}-${h.toString(16).padStart(8, "0")}`;
  const url = `${taskRef}?id=${id}`;
  return (globalThis as any).ravel.sheet(taskRef, url, slot, "large") && url;
}

/** True for the empty "New task" that More… files, while nothing has been filled in. */
export function isBlank(tasks: Tasks, open: string) {
  if (field(tasks, open, "body") !== "New task") return false;
  const item = tasks[open];
  return !item.notes && !item.due && !item.soft && !item.repeat && !item.done && item.priority === NORMAL && itemNoTags(item);
}

/** Shows a tag toggled on the task right away (see `pickTag`); the server saves it. */
export function toggleTag(tasks: Tasks, id: string, tagId: number, label: string, max: number) {
  return field(tasks, id, "body") === undefined ? "full" : pickTag(tasks[id], tagId, label, max);
}

export function toggled(list: PickedTag[], tag: PickedTag, max: number) {
  return toggledTags(list, tag, max);
}
export function hasTag(tasks: Tasks, id: string, tagId: number) {
  return itemHasTag(tasks[id], tagId);
}
export function noTags(tasks: Tasks, id: string) {
  return itemNoTags(tasks[id]);
}

/** Tells the page to send this task to the server. */
export function save(id: string) {
  dispatchEvent(new CustomEvent("task-save", { detail: { id } }));
}

export function payload(tasks: Tasks, id: string) {
  const item = tasks[id];
  return { id, body: item.body, done: item.done, due: item.due, soft: item.soft, repeat: item.repeat, priority: item.priority, notes: item.notes, images: item.images ?? [], lane: item.lane, auto: item.auto, created: item.created };
}

// ---- photos: shrunk in the browser, saved through the chat's upload, listed on the task as private/uploads paths

const MAX_PHOTOS = 10;
const PHOTO_SIDE = 1600;

async function shrink(file: Blob) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image"))), "image/jpeg", 0.85));
}

export const IMAGE_LINE = /^\s*!\[[^\]]*\]\([^)]*\)\s*$/;

export function notesWithPhotos(notes: string, paths: string[]) {
  const pictures = paths.map((path) => `![](/${path})`);
  return [notes.trimEnd(), ...pictures].filter(Boolean).join("\n");
}

export const withPhotos = <Entry extends { notes?: string }>(entry: Entry, paths: string[] = []) =>
  paths.length ? { ...entry, notes: notesWithPhotos(entry.notes ?? "", paths) } : entry;

export async function upload(input: HTMLInputElement, already = 0) {
  const files = [...(input.files ?? [])];
  input.value = "";
  const paths: string[] = [];
  for (const file of files) {
    if (already + paths.length >= MAX_PHOTOS) {
      ravel.haptic("warning");
      break;
    }
    try {
      paths.push(await globalThis.ravelChat!.upload(await shrink(file)));
    } catch {
      ravel.haptic("warning");
      break;
    }
  }
  if (paths.length) ravel.haptic("success");
  return paths;
}

export async function attachPhotos(tasks: Tasks, id: string, input: HTMLInputElement) {
  const paths = await upload(input);
  if (!paths.length || !tasks[id]) return;
  edit(tasks, id, "notes", notesWithPhotos(tasks[id].notes ?? "", paths));
  save(id);
}

export function removeNotePhoto(tasks: Tasks, id: string, box: HTMLElement) {
  const notes = tasks[id]?.notes;
  if (!notes) return;
  ravel.haptic("tap");
  const picture = `](${box.dataset.src})`;
  edit(tasks, id, "notes", notes.split("\n").filter((line) => !(IMAGE_LINE.test(line) && line.includes(picture))).join("\n"));
  box.remove();
  save(id);
}

export function pendingPhotos(paths: string[]) {
  return paths.map((path, index) => `
    <div class="task-photo">
      <img src="/${escapeHtml(path)}" alt="" />
      <button type="button" aria-label="Remove photo" data-on:click="evt.stopPropagation(); ravel.haptic('tap'); $newPhotos = $newPhotos.filter((path, at) => at !== ${index})">✕</button>
    </div>`).join("");
}

export function fit(field: HTMLTextAreaElement) {
  const size = () => {
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  };
  size();
  if (field.dataset.fit) return;
  field.dataset.fit = "1";
  let width = field.clientWidth;
  new ResizeObserver(() => {
    if (field.clientWidth === width) return;
    width = field.clientWidth;
    requestAnimationFrame(size);
  }).observe(field);
}

export function removePhoto(tasks: Tasks, id: string, path: string) {
  edit(tasks, id, "images", (tasks[id].images ?? []).filter((one) => one !== path));
  save(id);
}

export function photos(tasks: Tasks, id: string) {
  return (tasks[id]?.images ?? []).map((path) => `
    <div class="task-photo">
      <a href="/${escapeHtml(path)}" target="_blank" rel="noopener"><img src="/${escapeHtml(path)}" alt="" loading="lazy" /></a>
      <button type="button" aria-label="Remove photo" data-on:click="ravel.haptic('warning'); tasksView.removePhoto($_tasks, $open, '${escapeHtml(path)}')">✕</button>
    </div>`).join("");
}

// ---- which section a task is in

export function sectionOf(item: Pick<TaskItem, "done" | "priority" | "due" | "lane">, now = today()) {
  if (item.done) return "done";
  if (item.priority === HIGH) return "priority";
  if (item.due) return item.due < now ? "overdue" : item.due === now ? "today" : item.due <= addDays(now, UPCOMING_DAYS) ? "week" : "someday";
  if (item.lane === "soon") return "today";
  return item.lane === "unsorted" ? "unsorted" : "someday";
}

// ---- subtasks live in the notes as markdown checkboxes

export function subtasks(notes: string) {
  const boxes = notes.split("\n").map((line) => line.match(SUBTASK)).filter((box) => box !== null);
  return { done: boxes.filter((box) => box[1] !== " ").length, total: boxes.length };
}

function hasNotes(notes: string) {
  return notes.split("\n").some((line) => line.trim() && !SUBTASK.test(line) && !IMAGE_LINE.test(line));
}

export function addSubtask(tasks: Tasks, open: string, text: string) {
  const line = text.trim().replace(/\s+/g, " ");
  if (!line) return;
  const notes = field(tasks, open, "notes") ?? "";
  edit(tasks, open, "notes", `${notes}${notes && !notes.endsWith("\n") ? "\n" : ""}- [ ] ${line}`);
  save(open);
}

/** The editor changed the notes; `toggled` is {done} when a subtask's circle was tapped, which saves at once. */
export function setNotes(tasks: Tasks, open: string, notes: string, toggled: { done: boolean } | null) {
  edit(tasks, open, "notes", notes);
  if (!toggled) return;
  save(open);
  if (toggled.done) completeWhenAllSubtasksDone(tasks, open, "[x]");
}

/** Checking the last open subtask finishes the parent (a repeating one moves to its next date). */
function completeWhenAllSubtasksDone(tasks: Tasks, id: string, toggledRow: string) {
  const item = tasks[id];
  if (!item || item.done || !/\[[xX]\]/.test(toggledRow)) return;
  const { done, total } = subtasks(item.notes);
  if (total > 0 && done === total) toggle(tasks, id);
}

// ---- changing a task

const CELEBRATE_MS = 520;

/** The title is struck through, then the row fades and collapses (the CSS in tasks.css). Returns false when there's nothing to wait for. */
function celebrate(id: string) {
  navigator.vibrate?.([12, 40, 24]);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const box = document.querySelector(`input[data-on\\:change*="tasksView.toggle($_tasks, '${id}')"]`);
  const row = box?.closest(".task-row");
  if (!row) return false;
  row.classList.add("task-complete");
  return true;
}

/** Checking a repeating task moves it to its next date and clears its subtasks instead of finishing it. */
export function toggle(tasks: Tasks, id: string, now = today()) {
  const item = field(tasks, id, "body") === undefined ? null : tasks[id];
  if (!item) return;
  if (item.source) return tickLinked(item, id);
  if (!item.done && typeof document !== "undefined" && celebrate(id)) {
    setTimeout(() => finishToggle(tasks, id, now), CELEBRATE_MS);
    return;
  }
  finishToggle(tasks, id, now);
}

/** A linked task is finished by the app it belongs to: the server asks that app, and the list shows the result. */
function tickLinked(item: TaskItem, id: string) {
  if (!item.tick || item.done) return;
  if (typeof document === "undefined" || !celebrate(id)) return void dispatchEvent(new CustomEvent("task-tick", { detail: { id } }));
  setTimeout(() => dispatchEvent(new CustomEvent("task-tick", { detail: { id } })), CELEBRATE_MS);
}

function finishToggle(tasks: Tasks, id: string, now: string) {
  const item = tasks[id];
  if (!item) return;
  if (item.repeat && !item.done) {
    edit(tasks, id, "due", nextDue(item.repeat, item.due, now));
    edit(tasks, id, "notes", item.notes.replace(/\[[xX]\]/g, "[ ]"));
  } else {
    edit(tasks, id, "done", !item.done);
  }
  save(id);
}

const UNDATED: Record<string, string> = { someday: "someday", soon: "soon" };

/** Moves the open task to a date written in words ("tomorrow", "next week"), or to Today ("soon") or Someday without a date. */
export function moveTo(tasks: Tasks, open: string, words: string, now = today()) {
  const lane = UNDATED[words];
  const parsed = lane ? { due: "", soft: false } : parseDate(words, now);
  if (!parsed) return;
  edit(tasks, open, "due", parsed.due);
  edit(tasks, open, "soft", parsed.soft);
  // Whatever the owner picks counts as sorted, and Claude won't second-guess it.
  edit(tasks, open, "lane", lane ?? "someday");
  edit(tasks, open, "auto", false);
  save(open);
}

export function setRepeat(tasks: Tasks, open: string, words: string, now = today()) {
  const repeat = words.trim() ? parseRepeat(words) : "";
  if (repeat === null) return false;
  edit(tasks, open, "repeat", repeat);
  if (repeat && !field(tasks, open, "due")) edit(tasks, open, "due", firstDue(repeat, now));
  save(open);
  return true;
}

/** The current values shown on the editor's setting rows. */
export function dateValue(tasks: Tasks, open: string) {
  const due = field(tasks, open, "due");
  return due ? `${field(tasks, open, "soft") ? "by " : ""}${dueLabel(due, today())}` : "None";
}
export function repeatValue(tasks: Tasks, open: string) {
  return repeatText(field(tasks, open, "repeat") ?? "") || "Never";
}

export function repeatInput(tasks: Tasks, open: string) {
  return repeatText(field(tasks, open, "repeat") ?? "");
}

// ---- adding

function lineIndent(line: string) {
  return (line.match(/^\s*/)?.[0] ?? "").replace(/\t/g, "  ").length;
}

function cleanTitle(line: string) {
  return line.replace(LIST_MARKER, "").replace(HEADER_PREFIX, "").trim();
}

/** One entry per line of text; lines indented under another become its subtasks. Used when a pasted block turns out to be a list. */
export function splitLines(text: string, now = today(), at = Date.now()): NewTask[] {
  const all = text.split("\n");
  const pictures = all.filter((line) => IMAGE_LINE.test(line));
  const lines = all.filter((line) => line.trim() && !IMAGE_LINE.test(line) && !HEADER_LINE.test(line.trim()));
  const base = lines.length ? lineIndent(lines[0]) : 0;
  const found: (ReturnType<typeof parseTask> & { subtasks: string[] })[] = [];
  for (const line of lines) {
    const title = cleanTitle(line);
    if (!title) continue;
    if (found.length && lineIndent(line) >= base + SUBTASK_INDENT) found.at(-1)!.subtasks.push(title);
    else found.push({ ...parseTask(title, now), subtasks: [] });
  }
  const tasks = found.filter((entry) => entry.body);
  return tasks.map((entry, index) => {
    const priority = entry.priority ?? (tasks.length > 1 && !entry.due ? LOW : NORMAL);
    const notes = [...entry.subtasks.map((subtask) => `- [ ] ${subtask}`), ...(index ? [] : pictures)].join("\n");
    // Earlier lines get later creation times, so a pasted list shows in the order it was written.
    return { body: entry.body, done: false, due: entry.due, soft: entry.soft, repeat: entry.repeat, priority, notes, lane: entry.due || priority === HIGH ? "someday" : "unsorted", auto: false, created: at + tasks.length - index, updated: at };
  });
}

/**
 * What the typed or pasted text becomes. Several lines are one task for now (first line is the title, the rest its notes, untouched);
 * the sorting job asks Claude whether it was really a list and splits it then (`splitUnsorted` in triage.ts).
 */
export function parseLines(text: string, now = today(), at = Date.now()): NewTask[] {
  const entries = splitLines(text, now, at);
  if (entries.length < 2) return entries;
  const lines = text.split("\n").filter((line) => line.trim());
  const first = lines.findIndex((line) => cleanTitle(line) && !HEADER_LINE.test(line.trim()));
  const [head] = splitLines(lines[first], now, at);
  if (!head) return entries;
  const notes = lines.slice(first + 1).join("\n").trim();
  const priority = head.priority === LOW && !head.due ? NORMAL : head.priority;
  return [{ ...head, priority, notes, lane: head.due || priority === HIGH ? "someday" : "unsorted", created: at }];
}

/** The date and tags picked on the new-task row go onto what was typed; a date written in the text wins. */
export function withExtras(entry: NewTask, due: string, tags: { id: number | string; label: string }[] | undefined) {
  const out = { ...entry };
  if (due && !out.due) {
    Object.assign(out, { due, soft: false, lane: "someday", priority: out.priority === LOW ? NORMAL : out.priority });
  }
  if (tags?.length) out.tags = tags.map((tag) => ({ id: Number(tag.id), label: tag.label }));
  return out;
}

/** The date for a quick chip ("tomorrow"); picking the one already chosen (`current`) clears it. */
export function quickDue(words: string, current = "") {
  const due = parseDate(words, today())?.due ?? "";
  return due === current ? "" : due;
}

/** A short line under the input saying what the typed text will become. */
export function hint(text: string, now = today()) {
  const entries = parseLines(text, now);
  if (!entries.length) return "";
  const [first] = entries;
  const parts: string[] = [];
  if (first.due) parts.push(`${first.soft ? "by " : ""}${dueLabel(first.due, now)}`);
  if (first.repeat) parts.push(`↻ ${repeatText(first.repeat)}`);
  if (first.priority === HIGH) parts.push("high priority");
  if (first.priority === LOW) parts.push("low priority");
  const subtaskTotal = subtasks(first.notes).total;
  if (subtaskTotal) parts.push(`${subtaskTotal} subtasks`);
  else if (first.notes) parts.push("rest goes in notes");
  if (entries.length > 1) return `${entries.length} tasks${parts.length ? ` · first: ${parts.join(" · ")}` : ""}`;
  return parts.join(" · ");
}

// ---- the list

function byImportance([, a]: Entry, [, b]: Entry) {
  return b.priority - a.priority || b.created - a.created;
}

const pill = (label: string, tone: "neutral" | "info" = "neutral") => badge({ label, tone, size: "sm", pill: true }).value;

/** The chip for a linked task opens its app. `href` is checked to be a path on this site when the task is stored. */
function sourceLink(item: TaskItem) {
  return `<a href="${escapeHtml(item.href ?? "")}" class="no-underline">${pill(`${item.source} ↗`, "info")}</a>`;
}

/** A task added from a Planit trip or date links back to it. */
function planLink(item: TaskItem) {
  return `<a href="${escapeHtml(item.planHref ?? "")}" class="no-underline">${pill(`${item.plan ?? ""} ↗`, "info")}</a>`;
}

function lead(id: string, item: TaskItem) {
  if (item.source && !item.tick) {
    return item.done
      ? `<span class="task-mark task-mark-done" aria-label="Done">✓</span>`
      : `<a href="${escapeHtml(item.href ?? "")}" class="task-mark ${k.accent}" aria-label="Open to finish">↗</a>`;
  }
  return `<input type="checkbox" ${item.done ? "checked" : ""} data-on:change="ravel.haptic(el.checked ? 'success' : 'tap'), tasksView.toggle($_tasks, '${id}')" aria-label="Done" class="task-check" />`;
}

/** The due date and repeat as plain text under the title (accent when overdue). */
function meta(item: TaskItem, now: string) {
  const parts: string[] = [];
  if (item.due) parts.push(`${item.soft ? "by " : ""}${dueLabel(item.due, now)}`);
  if (item.repeat) parts.push(`↻ ${repeatText(item.repeat)}`);
  if (!parts.length) return "";
  const late = item.due && item.due < now && !item.done;
  return `<div class="mt-0.5 ${k.small} ${late ? k.accent + " font-semibold" : k.mute}">${escapeHtml(parts.join(" · "))}</div>`;
}

function chips(item: TaskItem) {
  const found: string[] = [];
  for (const tag of item.tags ?? []) found.push(pill(tag.label, "info"));
  if (item.plan && item.planHref) found.push(planLink(item));
  if (item.source) found.push(sourceLink(item));
  if (item.lane === "soon" && item.auto && !item.due) found.push(pill("✦ soon"));
  const progress = subtasks(item.notes);
  if (progress.total) found.push(pill(`${progress.done}/${progress.total}`));
  if (hasNotes(item.notes)) found.push(pill("≡ notes"));
  const pictures = (item.images?.length ?? 0) + item.notes.split("\n").filter((line) => IMAGE_LINE.test(line)).length;
  if (pictures) found.push(pill(`${pictures} ${pictures === 1 ? "photo" : "photos"}`));
  return found.length ? `<div class="mt-1.5 flex flex-wrap gap-1.5">${found.join("")}</div>` : "";
}

function row(id: string, item: TaskItem, now: string) {
  const title = item.priority === HIGH ? `<span class="${k.accent} font-bold">! </span>${renderInline(item.body)}` : renderInline(item.body);
  const open = `evt.target.closest('a') || (ravel.haptic('tap'), (tasksView.openTask('${id}') && @get('/_s/${taskRef}?id=${id}')))`;
  const gone = `$_tasks['${id}'].gone = true; dispatchEvent(new CustomEvent('task-remove', {detail: {id: '${id}'}}))`;
  const move = (label: string, icon: "sun" | "moon", words: string): RowAction => ({ label, icon, side: "leading", run: `tasksView.moveTo($_tasks, '${id}', '${words}')` });
  const actions: RowAction[] = [move("Today", "sun", "today"), move("Someday", "moon", "someday"), { label: "Delete", icon: "trash", danger: true, run: gone }];
  const content = `<div class="flex items-stretch gap-3">
      <div class="pt-[10px]">${lead(id, item)}</div>
      <div class="min-w-0 flex-1 cursor-pointer py-[10px]" data-row-text data-on:click="${open}">
        <div class="ask-title break-words ${k.body} ${item.done ? k.faint + " line-through" : k.ink}">${title}</div>
        ${meta(item, now)}${chips(item)}
      </div>
    </div>`;
  return swipeRow({ key: `task-${id}`, actions, ask: { kind: "task", id }, content: raw(content), contentClass: k.gutter, class: "task-row ask-item" }).value;
}

function sorted(key: string, entries: Entry[], now: string): Entry[] {
  if (key === "overdue") return entries.sort((a, b) => a[1].due.localeCompare(b[1].due) || byImportance(a, b));
  if (key === "priority") return entries.sort(([, a], [, b]) => (a.due || "9").localeCompare(b.due || "9") || b.created - a.created);
  if (key === "week") return entries.sort((a, b) => a[1].due.localeCompare(b[1].due) || byImportance(a, b));
  if (key === "done") return entries.sort(([, a], [, b]) => b.updated - a.updated);
  if (key === "someday") return entries.sort((a, b) => someRank(a[1], now) - someRank(b[1], now) || (a[1].due && b[1].due ? a[1].due.localeCompare(b[1].due) : 0) || byImportance(a, b));
  return entries.sort(byImportance);
}

/** Someday order: dated within two weeks, then undated, then dated further out. */
function someRank(item: Pick<TaskItem, "due">, now: string) {
  return !item.due ? 1 : item.due <= addDays(now, SOON_DAYS) ? 0 : 2;
}

function sectionHTML(key: string, title: string, entries: Entry[], now: string, first: boolean) {
  const rows = sorted(key, entries, now).map(([id, item]) => raw(row(id, item, now)));
  const gap = first ? "" : "mt-6";
  if (key === "done") {
    return `<details class="group ${gap}" ${doneOpen ? "open" : ""} data-on:toggle="tasksView.setDoneOpen(el.open)">
    <summary class="cursor-pointer list-none">${sectionLabel("Completed", { trail: raw(`<span class="flex items-center gap-2">${entries.length}<span class="transition-transform group-open:rotate-90">›</span></span>`) }).value}</summary>
    ${swipeList(rows).value}
  </details>`;
  }
  const body = entries.length ? swipeList(rows).value : `<p class="px-1 ${k.mute}">${TODAY_EMPTY}</p>`;
  return `<section class="${gap}">${sectionLabel(title, { trail: String(entries.length) }).value}${body}</section>`;
}

/** Whether the Done section is expanded; kept here so list re-renders don't collapse it again. */
let doneOpen = false;
export function setDoneOpen(open: boolean) {
  doneOpen = Boolean(open);
}

/** `tag` is "all", 0 (no tag) or a tag id (a task with several tags matches each of them); `query` matches the title or notes, ignoring case. */
export function matches(item: { body: string; notes?: string; tags?: PickedTag[] }, { tag = "all", query = "" }: Filter = {}) {
  if (!matchesTag(item, tag)) return false;
  const needle = String(query).trim().toLowerCase();
  return !needle || `${item.body}\n${item.notes ?? ""}`.toLowerCase().includes(needle);
}

/** Every section on one page, each after a divider. Today always shows; the others only when they have tasks (all of them, when `compact`). */
export function listHTML(tasks: Tasks, now = today(), compact = false, filter: Filter = {}) {
  const entries = Object.entries(tasks).filter(([id, item]) => ID.test(id) && !item.gone && matches(item, filter));
  const shown = SECTIONS.map(([section, title]) => [section, title, entries.filter(([, item]) => sectionOf(item, now) === section)] as const)
    .filter(([section, , mine]) => (section === "today" && !compact) || mine.length);
  return shown.map(([section, title, mine], index) => sectionHTML(section, title, mine, now, index === 0)).join("");
}
