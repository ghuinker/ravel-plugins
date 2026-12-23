import assert from "node:assert/strict";
import { addTag, attach } from "./db.ts";
import { addKind, forgetItems, type Item } from "./items.ts";
import { tagLines } from "./lines.ts";

const DAY = 86_400_000;
const chores: Item[] = [];
addKind("chore", { label: "Chore", plural: "Chores", icon: "check", list: () => chores });
const chore = (id: string, title: string, at: number, extra: Partial<Item>) => void chores.push({ kind: "chore", id, title, text: "", done: false, href: "/", at, ...extra });

Deno.test("only items that get finished count: open ones are named, and a tag goes quiet by them", () => {
  const now = Date.now() + 40 * DAY;
  const tag = addTag({ name: "Lantern", emoji: "", hue: 1 });
  chore("la", "Trim the wick", now - 20 * DAY, { open: true });
  chore("lb", "Buy oil", now - 30 * DAY, { done: true, open: false });
  chore("lc", "A note from today", now, {});
  forgetItems();
  for (const id of ["la", "lb", "lc"]) attach("chore", id, tag);
  const line = () => tagLines(now).find((entry) => entry.startsWith(`[${tag}] `));
  assert.equal(line(), `[${tag}] Lantern: 1 open (e.g. Trim the wick), QUIET for 20 days`);
  chores[0] = { ...chores[0], done: true, open: false };
  forgetItems();
  assert.equal(line(), `[${tag}] Lantern: nothing open, QUIET for 20 days`);
});
