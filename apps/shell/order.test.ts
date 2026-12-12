import assert from "node:assert/strict";
import { ordered } from "./order.ts";

const app = (label: string) => ({ label, icon: "home", path: "/" + label.toLowerCase(), app: label.toLowerCase() });
const more = { label: "More", icon: "ellipsis-horizontal", children: [app("Chats"), app("Settings")] };
const labels = (nav: ReturnType<typeof ordered>) => nav.map((n) => n.label);

Deno.test("an app after the More group moves before it", () => {
  assert.deepEqual(labels(ordered([app("Home"), app("Notes"), more, app("Partners")])), ["Home", "Notes", "Partners", "More"]);
  assert.deepEqual(labels(ordered([app("Home"), more, app("Partners"), app("Orders")])), ["Home", "Partners", "Orders", "More"]);
});

Deno.test("a nav with More last or no group is left alone, and an app after a middle group moves before it", () => {
  const last = [app("Home"), app("Notes"), more];
  assert.equal(ordered(last), last);
  const plain = [app("Home"), app("Notes")];
  assert.equal(ordered(plain), plain);
  assert.deepEqual(labels(ordered([app("Home"), more, app("Notes")])), ["Home", "Notes", "More"]);
});
