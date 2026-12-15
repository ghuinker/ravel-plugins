// Needs to run deno: `deno test -A apps/updates`.
import assert from "node:assert/strict";
import { denoTest } from "./git.ts";
import { canRun, put } from "./gitkit.ts";

Deno.test({
  name: "an app's tests run without the live site's variables",
  ignore: !canRun,
  fn: async () => {
    const root = Deno.makeTempDirSync();
    put(root, {
      "deno.json": JSON.stringify({ test: { permissions: { env: ["RAVEL_SITE", "RAVEL_DATA"] } } }),
      "apps/a/a.test.ts": `Deno.test("clean", () => {
  if (Deno.env.get("RAVEL_SITE") || Deno.env.get("RAVEL_DATA")) throw new Error("live site variables reached the tests");
});`,
    });
    const was = ["RAVEL_SITE", "RAVEL_DATA"].map((name) => [name, Deno.env.get(name)] as const);
    Deno.env.set("RAVEL_SITE", root);
    Deno.env.set("RAVEL_DATA", `${root}/data`);
    try {
      const result = await denoTest(root, "apps/a", true);
      assert.equal(result.ok, true, result.out);
      assert.match(result.out, /1 passed/);
    } finally {
      for (const [name, value] of was) value === undefined ? Deno.env.delete(name) : Deno.env.set(name, value);
    }
  },
});
