// The notes list in the browser (bundled by notes.client.ts as `notesView`): rendering, filtering and editing the open note.
import { dateGroup, firstLineLong, isBlank, longDate, notePreview, noteTitle, shortDate, splitBody } from "./format.ts";
import { html } from "@ravel/html.ts";
import { k } from "@ravel/ui/base.ts";
import { chip } from "@ravel/ui/controls.ts";
import { icon } from "@ravel/ui/icons.ts";
import { group, row as listRow, sectionLabel } from "@ravel/ui/list.ts";
import { emptyCard } from "@ravel/ui/sections.ts";
import { countTag, itemHasTag, itemNoTags, itemTagNames, matchesTag, type PickedTag, pickTag, tagsOf } from "../../lib/tag-pick.ts";

/** A note as the page holds it in `$_notes` (see `toItem` in index.ts). */
export type NoteItem = {
  /** The whole text: its first line is the title. */
  body: string;
  /** A title written for a note with no short first line. */
  auto?: string;
  pinned: boolean;
  trashed: boolean;
  updated: number;
  tags?: PickedTag[];
  gone?: boolean;
  /** The server may hold this note (it had text once). */
  sent?: boolean;
};
export type Notes = Record<string, NoteItem>;

const PINNED = "Pinned";
const ID = /^[a-z][a-z0-9]*$/;
const VIEW_KEY = "notes.view";

/** A field of the open note, or undefined. Reading $_notes[id] for a missing id would create it. */
export function field<K extends keyof NoteItem>(notes: Notes, open: string, name: K): NoteItem[K] | undefined {
  Object.keys(notes);
  if (!open || !Object.hasOwn(notes, open) || notes[open].gone) return undefined;
  return notes[open][name];
}

export function edit<K extends keyof NoteItem>(notes: Notes, open: string, name: K, value: NoteItem[K]) {
  if (field(notes, open, name) === undefined || notes[open][name] === value) return;
  notes[open][name] = value;
  notes[open].updated = Date.now();
  if (name === "body" && !isBlank(String(value))) notes[open].sent = true;
}

/** A note shown in the list and counted: not deleted from the page, and with something in it. */
const shown = (note: NoteItem) => !note.gone && !isBlank(note.body);

/** Opening a note and leaving it again with nothing in it removes it. Returns whether the server may hold it (so it needs telling). */
export function dropBlank(notes: Notes, id: string) {
  if (!id || field(notes, id, "body") === undefined) return false;
  const note = notes[id];
  if (!isBlank(note.body) || note.pinned || note.trashed || tagsOf(note).length) return false;
  note.gone = true;
  return Boolean(note.sent);
}

let lastOpen = "";
/** Called as the open note changes: returns the id of the note just left if it was empty and had reached the server, else "". */
export function leaving(notes: Notes, open: string) {
  const old = lastOpen;
  if (old === open) return "";
  lastOpen = open;
  return dropBlank(notes, old) ? old : "";
}

/** The text with a title line put on top: the written title when there is one, otherwise an empty line to type it in. */
export function addTitle(notes: Notes, open: string) {
  const body = field(notes, open, "body");
  if (body === undefined) return;
  edit(notes, open, "body", `${notes[open].auto ?? ""}\n${body}`);
}

/** The tag that makes a note a checklist: its menu offers Reset. */
export const CHECKLIST_TAG = "Checklist";

export function isChecklist(notes: Notes, id: string) {
  return typeof notes[id] === "object" && tagsOf(notes[id]).some((tag) => tag.label === CHECKLIST_TAG);
}

/** The text with every ticked box (`- [x]`) cleared; the rest is untouched. */
export function uncheck(body: string) {
  return body.replace(/^(\s*(?:[-*+]|\d+\.) )\[[xX]\]/gm, "$1[ ]");
}

/** Clears every box in the open note. */
export function resetChecks(notes: Notes, open: string) {
  const body = field(notes, open, "body");
  if (body !== undefined) edit(notes, open, "body", uncheck(body));
}

/** Whether the open note's first line is a paragraph, so it has no title of its own. */
export function longFirst(notes: Notes, open: string) {
  return firstLineLong(field(notes, open, "body") ?? "");
}

export { firstLineLong };

/** `view` is "all" (every note that isn't deleted) or "trash". */
export function inView(note: Pick<NoteItem, "trashed">, view: string) {
  return view === "trash" ? note.trashed : !note.trashed;
}

export function count(notes: Notes, view: string) {
  return Object.values(notes).filter((note) => shown(note) && inView(note, view)).length;
}

/** How many notes (not deleted) carry a tag; 0 counts the untagged ones. */
export function tagCount(notes: Notes, tag: string | number) {
  return countTag(Object.values(notes).filter((note) => shown(note) && inView(note, "all")), tag);
}

/** `tag` is "all", 0 (no tag) or a tag id; a note with several tags shows under each. */
function matches(note: NoteItem, query: string, tag: string | number = "all") {
  if (!matchesTag(note, tag)) return false;
  return !query || `${note.auto ?? ""}\n${note.body}`.toLowerCase().includes(query);
}

/** Shows a tag toggled on the note right away (see `pickTag`); the server saves it. */
export function toggleTag(notes: Notes, id: string, tagId: number, label: string, max: number) {
  return field(notes, id, "body") === undefined ? "full" : pickTag(notes[id], tagId, label, max);
}

export function hasTag(notes: Notes, id: string, tagId: number) {
  return typeof notes[id] === "object" && itemHasTag(notes[id], tagId);
}
export function noTags(notes: Notes, id: string) {
  return typeof notes[id] === "object" && itemNoTags(notes[id]);
}
export function tagValue(notes: Notes, id: string) {
  return itemTagNames(notes[id]);
}

/** One note in the list: title, then date and the first line of text, a pin when pinned, and tag chips when a tag filter is on. */
function row(id: string, note: NoteItem, open: string, now: Date, withTags: boolean) {
  const { title, text } = splitBody(note.body);
  const written = note.auto && firstLineLong(note.body) ? note.auto : "";
  const heading = written || noteTitle(title);
  const preview = notePreview(written ? note.body : text);
  const line = listRow({
    title: heading,
    sub: html`<span class="font-medium">${shortDate(new Date(note.updated), now)}</span> ${preview}`,
    trail: note.pinned ? icon("pin", k.accent, 14) : undefined,
    children: withTags && tagsOf(note).length ? tagsOf(note).map((tag) => chip({ label: tag.label, size: "sm" })) : undefined,
  });
  return html`<a href="/notes/${id}" data-on:click="ravel.haptic('tap'); evt.preventDefault(); $open = '${id}'" class="block no-underline ${id === open ? "bg-[var(--ui-accent-soft)]" : "hover:bg-[var(--ui-wash)]"}">${line}</a>`;
}

export function listHTML(notes: Notes, view: string, q: string, open: string, now = new Date(), tag: string | number = "all") {
  const query = q.trim().toLowerCase();
  const found = Object.entries(notes)
    .filter(([id, note]) => ID.test(id) && shown(note) && inView(note, view) && matches(note, query, tag))
    .sort(([, a], [, b]) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
  if (!found.length) {
    const empty = query ? { title: "No results", text: "Try another word.", icon: "search" as const } : view === "trash" ? { title: "Nothing deleted", text: "Deleted notes stay here for 30 days.", icon: "trash" as const } : { title: "No notes yet", text: "Tap the new note button to write one.", icon: "edit" as const };
    return emptyCard(empty).value;
  }
  const groups = new Map<string, ReturnType<typeof row>[]>();
  for (const [id, note] of found) {
    const label = note.pinned ? PINNED : query ? "Results" : dateGroup(new Date(note.updated), now);
    groups.set(label, [...(groups.get(label) ?? []), row(id, note, open, now, tag !== "all")]);
  }
  return [...groups].map(([label, rows]) => html`${sectionLabel(label)}${group(rows)}`.value).join("");
}

export function editedAt(notes: Notes, open: string) {
  const updated = field(notes, open, "updated");
  return updated ? longDate(new Date(updated)) : "";
}

export function savedView(notes: Notes) {
  let saved: { view?: string; folder?: string; open?: string } = {};
  try {
    saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}");
  } catch {}
  return { view: saved.view === "trash" || saved.folder === "trash" ? "trash" : "all", open: field(notes, saved.open ?? "", "body") === undefined ? "" : saved.open };
}

export function saveView(open: string, view: string) {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify({ open, view }));
  } catch {}
}
