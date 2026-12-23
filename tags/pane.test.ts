import assert from "node:assert/strict";
import type { Ctx } from "@ravel/types.ts";
import { addTag, listTags } from "./db.ts";
import { add, rename } from "./pane.ts";

const call = (action: (ctx: Ctx) => void, signals: Record<string, unknown>, query = "") => {
  action({ signals, query: new URLSearchParams(query) } as unknown as Ctx);
  return signals;
};
const mine = () => listTags().map((tag) => tag.name).filter((name) => /^(harbor|quill)$/i.test(name)).sort();

Deno.test("two tags never get the same name", () => {
  const harbor = addTag({ name: "Harbor", emoji: "", hue: 1 });
  addTag({ name: "Quill", emoji: "", hue: 2 });

  const added = call(add, { newtag: "quill " });
  assert.deepEqual(mine(), ["Harbor", "Quill"]);
  assert.match(String(added.tagerror), /already a tag called/);

  const renamed = call(rename, { [`tagname${harbor}`]: "QUILL" }, `id=${harbor}`);
  assert.deepEqual(mine(), ["Harbor", "Quill"]);
  assert.equal(renamed[`tagname${harbor}`], "Harbor");
  assert.match(String(renamed.tagerror), /already a tag called/);

  const own = call(rename, { [`tagname${harbor}`]: "HARBOR" }, `id=${harbor}`);
  assert.deepEqual(mine(), ["HARBOR", "Quill"]);
  assert.equal(own.tagerror, "");
});
