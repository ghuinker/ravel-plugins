// Needs to run git: `deno test -A apps/updates`.
import assert from "node:assert/strict";
import { readInstalled } from "./installed.ts";
import { updateSpace } from "./space.ts";
import {
  canRun,
  deps,
  git,
  LINES,
  put,
  read,
  space,
  Upstream,
} from "./gitkit.ts";

Deno.test({
  name:
    "an entry with its own repo updates from that repo's clone, after a review",
  ignore: !canRun,
  fn: async () => {
    const main = new Upstream();
    const mainBase = main.commit({ "apps/a/x.ts": "a\n" });
    const other = new Upstream();
    const otherBase = other.commit({ "apps/b/x.ts": "b\n" });
    const apps = {
      a: { base: mainBase },
      b: { base: otherBase, repo: other.url },
    };
    const root = space(main, mainBase, { apps }, {
      "apps/a/x.ts": "a\n",
      "apps/b/x.ts": "b\n",
    });
    git(
      root,
      "clone",
      "-q",
      "--depth",
      "1",
      other.url,
      `plugins/${other.dir.split("/").pop()}`,
    );
    main.commit({ "apps/a/x.ts": "a2\n" });
    other.commit({ "apps/b/x.ts": "b2\n" });
    const reviews: string[] = [];
    const run = deps(root, {
      review: (
        _repo,
        diff,
      ) => (reviews.push(diff),
        Promise.resolve(
          diff.includes("b2") ? "UNSAFE: sends secrets" : "SAFE",
        )),
    });
    const report = await updateSpace(root, run);
    assert.equal(read(root, "apps/b/x.ts"), "b\n");
    assert.match(report.failed[0].reason, /sends secrets/);
    assert.match(reviews.join(""), /\+b2/);
    assert.equal(read(root, "apps/a/x.ts"), "a2\n");
  },
});

Deno.test({
  name:
    "a file added upstream over a different file of the owner is a conflict",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({ "apps/a/x.ts": "x\n" });
    const root = space(up, base, {}, {
      "apps/a/x.ts": "x\n",
      "apps/a/new.ts": "mine\n",
    });
    up.commit({ "apps/a/new.ts": "theirs\n" });
    const run = deps(root);
    await updateSpace(root, run);
    assert.deepEqual(run.resolved, [["apps/a/new.ts"]]);
    assert.equal(read(root, "apps/a/new.ts"), "mine\n");
  },
});

Deno.test({
  name:
    "a lib file new upstream is copied in, recorded and committed; one the space has is left alone",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({ "apps/a/x.ts": "x\n", "lib/old.ts": "o\n" });
    const root = space(up, base, {}, {
      "apps/a/x.ts": "x\n",
      "lib/old.ts": "mine\n",
    });
    const head = up.commit({
      "apps/a/x.ts": "x2\n",
      "lib/new.ts": "n\n",
      "lib/old.ts": "o2\n",
    });
    const report = await updateSpace(root, deps(root));
    assert.equal(read(root, "lib/new.ts"), "n\n");
    assert.equal(read(root, "lib/old.ts"), "mine\n");
    assert.deepEqual(readInstalled(root)!.lib, { "new.ts": { base: head } });
    assert.equal(report.restart, true);
    assert.deepEqual(report.updated.map((one) => one.label).sort(), [
      "a",
      "lib/new.ts",
    ]);
    assert.equal(git(root, "status", "--porcelain"), "");
    const blocked = space(up, base, {}, {
      "apps/a/x.ts": "x\n",
      "lib/old.ts": "mine\n",
    });
    const unsafe = await updateSpace(
      blocked,
      deps(blocked, {
        review: () => Promise.resolve("UNSAFE: fetches and runs text"),
      }),
    );
    assert.throws(() => read(blocked, "lib/new.ts"));
    assert.match(
      unsafe.failed.find((one) => one.label === "lib/new.ts")!.reason,
      /fetches and runs text/,
    );
  },
});
