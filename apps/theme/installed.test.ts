import assert from "node:assert/strict";
import { themeSpace } from "./installed.ts";

Deno.test("a theme without a space.json puts nothing on the space", () => {
  assert.equal(themeSpace("ravel"), undefined);
  assert.equal(themeSpace("no-such-theme"), undefined);
});
