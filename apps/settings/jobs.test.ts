import assert from "node:assert/strict";
import { appPaths } from "@ravel/apps.ts";
import { db } from "@ravel/db.ts";
import { describeJob, enabledJobs, jobEnabled, listJobs } from "./jobs.ts";

Deno.test("a job's description is its exported description or its first-line comment", () => {
  assert.equal(describeJob("// Tidy up.\nexport default () => {}"), "Tidy up.");
  assert.equal(describeJob('import x from "y";\nexport const description = "Syncs \\"all\\" feeds.";\nexport default () => {}'), 'Syncs "all" feeds.');
  assert.equal(describeJob("// Old.\nexport const description = 'Hourly: it\\'s new.';"), "Hourly: it's new.");
  assert.equal(describeJob("export default () => {}"), "");
});

const tags = appPaths().find((entry) => entry.app === "tags");

Deno.test({ name: "every app's jobs are listed with their app and description", ignore: !tags, fn: async () => {
  const sweep = (await listJobs()).find((job) => job.name === "tag-sweep");
  assert.equal(sweep?.app, "tags");
  assert.equal(sweep?.path, `${tags!.dir}/sweep`);
  assert.ok(sweep?.description);
} });

const chats = appPaths().find((entry) => entry.app === "chats");

Deno.test({ name: "a job given as { path, watch } is listed by its path", ignore: !chats, fn: async () => {
  const summaries = (await listJobs()).find((job) => job.name === "chat-summaries");
  assert.equal(summaries?.path, `${chats!.dir}/summary`);
} });

Deno.test("a switched-off job is left out of enabledJobs", () => {
  db.exec("DELETE FROM settings WHERE key LIKE 'settings.job-off.%'");
  try {
    db.exec("INSERT INTO settings (key, value) VALUES ('settings.job-off.b', '1')");
    assert.equal(jobEnabled("a"), true);
    assert.equal(jobEnabled("b"), false);
    assert.deepEqual(enabledJobs({ a: "./a", b: "./b" }), { a: "./a" });
    assert.deepEqual(enabledJobs({ a: { path: "./a", watch: ["x"] }, b: { path: "./b" } }), { a: { path: "./a", watch: ["x"] } });
  } finally {
    db.exec("DELETE FROM settings WHERE key LIKE 'settings.job-off.%'");
  }
});
