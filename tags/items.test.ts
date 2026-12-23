import assert from "node:assert/strict";
import { addKind, allItems, forgetItems, KINDS } from "./items.ts";

Deno.test("an app whose list throws is left out and the others still show", () => {
  const kind = { label: "Thing", plural: "Things", icon: "🔹" };
  addKind("broken", { ...kind, list: () => { throw new Error("no such table"); } });
  addKind("fine", { ...kind, list: () => [{ kind: "fine", id: "one", title: "One", text: "", done: false, href: "/", at: 0 }] });
  forgetItems();
  try {
    assert.ok(allItems().has("fine:one"));
  } finally {
    delete KINDS.broken;
    delete KINDS.fine;
    forgetItems();
  }
});
