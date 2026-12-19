import assert from "node:assert/strict";
import { settings } from "./settings.ts";
import { currentMode, setPick } from "./picks.ts";
import { currentChoice, mode } from "./account.ts";
import { followSun } from "./schedule.ts";
import { writeTheme } from "./write.ts";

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

Deno.test({ name: "choosing Auto saves the sun mode, and a hand-picked mode turns it off", ignore: !canWrite, fn: () => withoutThemeFiles(async () => {
  const was = { auto: settings.get("auto"), mode: currentMode() };
  await mode({ query: new URLSearchParams("value=dark") } as never);
  assert.equal(settings.get("auto"), false);
  assert.equal(currentMode(), "dark");
  assert.equal(currentChoice(), "dark");
  await mode({ query: new URLSearchParams("value=auto") } as never);
  assert.equal(settings.get("auto"), true);
  assert.equal(currentMode(), "sun");
  assert.equal(currentChoice(), "auto");
  assert.equal((await followSun()).changed, false);
  setPick("mode", "light");
  assert.equal((await followSun()).changed, true);
  assert.equal(currentMode(), "sun");
  settings.set("auto", false);
  setPick("mode", "light");
  assert.equal((await followSun({ force: true })).changed, false);
  assert.equal(currentMode(), "light");
  settings.set("auto", was.auto);
  setPick("mode", was.mode);
  await writeTheme();
}) });

Deno.test("a sun pick survives currentMode", () => {
  const was = currentMode();
  setPick("mode", "sun");
  assert.equal(currentMode(), "sun");
  setPick("mode", was);
});
