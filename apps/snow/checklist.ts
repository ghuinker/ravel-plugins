// Ski trip checklists: Notes tagged "Checklist" and "Ski Season", shown and ticked right on /snow (the note itself is kept in Notes).
import { html } from "@ravel/html.ts";
import { action, argText } from "@ravel/action.ts";
import type { Ctx } from "@ravel/types.ts";
import { menu } from "@ravel/ui/menu.ts";
import { rowGroup, sect } from "./ui.ts";
import { readNote, readNotes, splitBody, upsertNote } from "@app/notes/api.ts";
import { tagLabel, tagsOf } from "@app/tags/api.ts";

const TAGS = ["Checklist", "Ski Season"];
const BOX = /^(\s*(?:[-*+]|\d+\.) )\[([ xX])\]/;
const ID = /^[a-z][a-z0-9]*$/;

/** Ticked and total boxes in a note's text. */
export function progress(body: string) {
  const boxes = body.split("\n").map((line) => BOX.exec(line)).filter((box) => box !== null);
  return { done: boxes.filter((box) => box[2] !== " ").length, total: boxes.length };
}

/** The text with one line's box flipped (`on` ticks it), or every box cleared when `line` is -1. */
export function setBoxes(body: string, line: number, on: boolean) {
  return body.split("\n").map((text, index) => (line === -1 || index === line ? text.replace(BOX, `$1[${line === -1 ? " " : on ? "x" : " "}]`) : text)).join("\n");
}

function isSkiChecklist(id: string) {
  const names = tagsOf("note", id).map((tag) => tagLabel(tag));
  return TAGS.every((name) => names.includes(name));
}

export function skiChecklists() {
  return readNotes().filter((note) => note.deleted_at === null && isSkiChecklist(note.id));
}

/** Ticks or unticks one item (`line` is its line in the note), or clears them all with `line` -1. */
export function tick(ctx: Ctx) {
  const id = argText(ctx, "id");
  const note = ID.test(id) ? readNote(id) : undefined;
  if (!note || !isSkiChecklist(id)) return;
  const line = Number(argText(ctx, "line"));
  if (!Number.isInteger(line)) return;
  upsertNote(id, setBoxes(note.body, line, argText(ctx, "on") === "1"), ctx.at);
}

function checklistBlock(ctx: Ctx, note: { id: string; body: string }) {
  const { title, text } = splitBody(note.body);
  const { done, total } = progress(note.body);
  const lines = text.split("\n");
  const rows = lines.flatMap((raw, index) => {
    const line = index + 1; // the title is line 0
    const box = BOX.exec(raw);
    if (box) {
      const on = box[2] !== " ";
      const label = raw.slice(box[0].length).trim();
      const post = action(ctx, "tick", { id: note.id, line: String(line), on: on ? "0" : "1" });
      return [html`<label class="flex min-h-[var(--ui-row,48px)] items-center gap-3 px-[var(--ui-gutter,16px)] py-2"><input type="checkbox" class="sn-check" ${on ? "checked" : ""} data-on:change="ravel.haptic('select'); ${post}" /><span class="flex-1">${label}</span></label>`];
    }
    const heading = raw.replace(/[*_#]/g, "").trim();
    return heading ? [html`<div class="px-[var(--ui-gutter,16px)] pb-1 pt-3 text-sm font-medium sn-mute">${heading}</div>`] : [];
  });
  const more = menu({ key: `pack-${note.id}`, title: title || "Checklist", options: [
    { label: "Reset checklist", icon: "repeat", run: `ravel.haptic('success'); ${action(ctx, "tick", { id: note.id, line: "-1", on: "0" })}` },
    { label: "Open in Notes", icon: "note", href: `/notes/${note.id}` },
  ] });
  return sect(title || "Checklist", rowGroup(rows), { note: total ? (done === total ? "All packed" : `${done} of ${total}`) : "", menu: more });
}

export function checklistSection(ctx: Ctx) {
  const notes = skiChecklists();
  return notes.length ? html`${notes.map((note) => checklistBlock(ctx, note))}` : "";
}
