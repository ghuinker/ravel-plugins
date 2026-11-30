import assert from "node:assert/strict";
import { type Installed, repoName, shouldTry, sources } from "./installed.ts";
import { hasMarkers } from "./merge.ts";
import { reportText } from "./space.ts";

const installed: Installed = {
  repo: "https://github.com/ghuinker/ravel-plugins.git",
  clone: "plugins/ravel-plugins",
  apps: {
    todo: { base: "a1" },
    extra: { base: "b1", repo: "https://example.com/me/extras.git" },
  },
  lib: { "time.ts": { base: "a1" } },
};

Deno.test("entries without a repo use the top-level repo and its clone", () => {
  const [main, other] = sources(installed);
  assert.equal(main.clone, "plugins/ravel-plugins");
  assert.deepEqual(main.items.map((one) => one.label), ["todo", "lib/time.ts"]);
  assert.equal(other.repo, "https://example.com/me/extras.git");
  assert.equal(other.clone, "plugins/extras");
  assert.equal(other.items[0].prefix, "apps/extra/");
});

Deno.test("a diverged entry is retried only when the repo head moves", () => {
  const entry = {
    base: "a1",
    diverged: { head: "c3", reason: "tests failed" },
  };
  assert.equal(shouldTry(entry, "c3"), false);
  assert.equal(shouldTry(entry, "d4"), true);
  assert.equal(shouldTry({ base: "d4" }, "d4"), false);
});

Deno.test("repo names and conflict markers", () => {
  assert.equal(repoName("git@github.com:me/thing.git"), "thing");
  assert.equal(repoName("https://example.com/me/extras/"), "extras");
  assert.equal(
    hasMarkers("a\n<<<<<<< yours\nx\n=======\ny\n>>>>>>> upstream\n"),
    true,
  );
  assert.equal(hasMarkers("a << b\n"), false);
});

Deno.test("the report says what updated, what failed and when to restart", () => {
  assert.equal(reportText({ updated: [], failed: [], restart: false }), null);
  const text = reportText({
    updated: [{ label: "todo", repo: "r", head: "h" }, {
      label: "lib/time.ts",
      repo: "r",
      head: "h",
    }],
    failed: [{ label: "tags", reason: "tests failed" }],
    restart: true,
  });
  assert.equal(text?.title, "Plugins updated");
  assert.match(text!.body, /Updated todo, lib\/time.ts\./);
  assert.match(text!.body, /Could not update tags: tests failed\./);
  assert.match(text!.body, /Restart/);
});
