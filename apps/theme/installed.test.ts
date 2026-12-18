import assert from "node:assert/strict";
import { themeSpace } from "./installed.ts";

Deno.test("a theme's space.json is what picking it puts on a space", () => {
  const ravel = JSON.parse(Deno.readTextFileSync(new URL("./themes/ravel/space.json", import.meta.url)));
  assert.deepEqual(themeSpace("ravel"), ravel);
  assert.equal(themeSpace("no-such-theme"), undefined);
});
