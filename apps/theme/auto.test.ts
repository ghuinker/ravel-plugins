import assert from "node:assert/strict";
import { settings } from "./settings.ts";
import { currentMode, setPick } from "./picks.ts";
import { mode } from "./account.ts";
import { followSun } from "./schedule.ts";
import { writeTheme } from "./write.ts";
import { isNight } from "./sun.ts";
import { userZone } from "@app/settings/api.ts";

const canWrite = Deno.permissions.querySync({ name: "write" }).state === "granted";

async function withoutThemeFiles(run: () => Promise<void>) {
  const real = { mkdirSync: Deno.mkdirSync, writeTextFileSync: Deno.writeTextFileSync, removeSync: Deno.removeSync };
  Object.assign(Deno, { mkdirSync: () => {}, writeTextFileSync: () => {}, removeSync: () => {} });
  try {
    await run();
  } finally {
    Object.assign(Deno, real);
  }
}

Deno.test({ name: "choosing Auto applies the sun's current mode at once", ignore: !canWrite, fn: () => withoutThemeFiles(async () => {
  const was = { auto: settings.get("auto"), mode: currentMode() };
  settings.set("auto", true);
  await followSun({ force: true });
  const want = isNight(Date.now(), userZone()) ? "dark" : "light";
  const other = want === "dark" ? "light" : "dark";
  await mode({ query: new URLSearchParams("value=" + other) } as never);
  assert.equal(settings.get("auto"), false);
  assert.equal(currentMode(), other);
  await mode({ query: new URLSearchParams("value=auto") } as never);
  assert.equal(settings.get("auto"), true);
  assert.equal(currentMode(), want);
  setPick("mode", other);
  assert.equal((await followSun()).changed, false);
  assert.equal(currentMode(), other);
  assert.equal((await followSun({ force: true })).changed, true);
  assert.equal(currentMode(), want);
  settings.set("auto", was.auto);
  setPick("mode", was.mode);
  await writeTheme();
}) });
