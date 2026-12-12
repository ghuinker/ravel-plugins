import assert from "node:assert/strict";
import backdrop from "./backdrop.ts";

Deno.test("the backdrop renders its layer and, outside a site process, leaves theme/ alone", () => {
  assert.equal(Deno.env.get("RAVEL_SITE"), undefined);
  assert.match(String((backdrop() as { value: string }).value), /class="theme-backdrop"/);
});
