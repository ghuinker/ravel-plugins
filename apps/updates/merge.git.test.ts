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
  name: "a clean merge keeps the owner's edit and commits it",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({ "apps/a/x.ts": LINES, "apps/a/y.ts": "y\n" });
    const root = space(up, base, {}, {
      "apps/a/x.ts": LINES.replace("five", "FIVE"),
      "apps/a/y.ts": "y\n",
    });
    const head = up.commit({ "apps/a/x.ts": LINES.replace("one", "ONE") });
    const report = await updateSpace(root, deps(root));
    assert.equal(read(root, "apps/a/x.ts"), "ONE\ntwo\nthree\nfour\nFIVE\n");
    assert.deepEqual(report.updated.map((one) => one.label), ["a"]);
    assert.equal(readInstalled(root)!.apps.a.base, head);
    assert.match(
      git(root, "log", "-1", "--format=%s"),
      new RegExp(`^Update a from .* ${head.slice(0, 7)}`),
    );
    assert.equal(git(root, "status", "--porcelain"), "");
  },
});

Deno.test({
  name: "a conflict goes to the resolver and its fix is kept",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({ "apps/a/x.ts": LINES });
    const root = space(up, base, {}, {
      "apps/a/x.ts": LINES.replace("three", "mine"),
    });
    up.commit({ "apps/a/x.ts": LINES.replace("three", "theirs") });
    const run = deps(root, {
      resolve: (files) => {
        for (const path of files) {
          put(root, { [path]: LINES.replace("three", "mine and theirs") });
        }
        return Promise.resolve();
      },
    });
    const report = await updateSpace(root, run);
    assert.deepEqual(run.resolved, [["apps/a/x.ts"]]);
    assert.equal(
      read(root, "apps/a/x.ts"),
      LINES.replace("three", "mine and theirs"),
    );
    assert.equal(report.failed.length, 0);
  },
});

Deno.test({
  name:
    "a failing test or leftover markers restore the files and mark the entry diverged until the repo moves",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({ "apps/a/x.ts": LINES });
    const mine = LINES.replace("five", "FIVE");
    const root = space(up, base, {}, { "apps/a/x.ts": mine });
    const bad = up.commit({
      "apps/a/x.ts": LINES.replace("one", "ONE"),
      "apps/a/new.ts": "n\n",
    });
    const failing = deps(root, {
      test: () => Promise.resolve({ ok: false, out: "boom" }),
    });
    const report = await updateSpace(root, failing);
    assert.equal(read(root, "apps/a/x.ts"), mine);
    assert.throws(() => read(root, "apps/a/new.ts"));
    const entry = readInstalled(root)!.apps.a;
    assert.equal(entry.base, base);
    assert.equal(entry.diverged?.head, bad);
    assert.match(report.failed[0].reason, /tests failed: boom/);
    const again = deps(root);
    assert.deepEqual((await updateSpace(root, again)).failed, []);
    assert.deepEqual(again.tested, []);
    up.commit({ "apps/a/y.ts": "y\n" });
    const retried = deps(root);
    const final = await updateSpace(root, retried);
    assert.deepEqual(final.updated.map((one) => one.label), ["a"]);
    assert.equal(readInstalled(root)!.apps.a.diverged, undefined);

    const stuck = space(up, base, {}, {
      "apps/a/x.ts": LINES.replace("one", "mine"),
    });
    const left = await updateSpace(stuck, deps(stuck));
    assert.match(left.failed[0].reason, /conflicts in apps\/a\/x.ts/);
    assert.equal(read(stuck, "apps/a/x.ts"), LINES.replace("one", "mine"));
  },
});

Deno.test({
  name:
    "upstream additions arrive and deletions go only when the owner never edited the file",
  ignore: !canRun,
  fn: async () => {
    const up = new Upstream();
    const base = up.commit({
      "apps/a/keep.ts": "k\n",
      "apps/a/gone.ts": "g\n",
      "apps/a/edited.ts": "e\n",
      "lib/time.ts": "t1\n",
    });
    const root = space(up, base, { lib: { "time.ts": { base } } }, {
      "apps/a/keep.ts": "k\n",
      "apps/a/gone.ts": "g\n",
      "apps/a/edited.ts": "mine\n",
      "apps/a/blocked.ts": "mine\n",
      "lib/time.ts": "t1\n",
    });
    up.commit({
      "apps/a/gone.ts": null,
      "apps/a/edited.ts": null,
      "apps/a/added.ts": "a\n",

      "lib/time.ts": "t2\n",
    });
    const report = await updateSpace(
      root,
      deps(root, { resolve: () => Promise.resolve() }),
    );
    assert.throws(() => read(root, "apps/a/gone.ts"));
    assert.equal(read(root, "apps/a/edited.ts"), "mine\n");
    assert.equal(read(root, "apps/a/added.ts"), "a\n");
    assert.equal(read(root, "lib/time.ts"), "t2\n");
    assert.equal(report.restart, true);
    assert.deepEqual(report.failed, []);
  },
});
