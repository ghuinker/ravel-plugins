import assert from "node:assert/strict";
import { use } from "./picker.ts";
import { currentTheme, setTheme } from "./site-theme.ts";
import { editable } from "./spaces.ts";

const canWrite = Deno.permissions.querySync({ name: "write" }).state === "granted";

// The theme's own state() resolves apps/theme against RAVEL_SITE, so the site here is the folder this app sits in; the files the test makes in it are removed again.
const root = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");

async function withSite(spaces: unknown, fn: () => Promise<void>) {
  const previous = Deno.env.get("RAVEL_SITE");
  const hadApp = await Deno.stat(`${root}/app.ts`).then(() => true, () => false);
  Deno.env.set("RAVEL_SITE", root);
  try {
    await Deno.mkdir(`${root}/theme`, { recursive: true });
    if (!hadApp) await Deno.writeTextFile(`${root}/app.ts`, "export default {};\n");
    await Deno.writeTextFile(`${root}/theme/spaces.json`, typeof spaces === "string" ? spaces : JSON.stringify(spaces));
    await fn();
  } finally {
    if (previous === undefined) Deno.env.delete("RAVEL_SITE");
    else Deno.env.set("RAVEL_SITE", previous);
    await Deno.remove(`${root}/theme/spaces.json`).catch(() => {});
    if (!hadApp) await Deno.remove(`${root}/app.ts`).catch(() => {});
  }
}

const pick = (query: string) => use({ query: new URLSearchParams(query) } as never);

Deno.test({ name: "picking a theme puts it on the space the owner is in and keeps that space's nav and apps", ignore: !canWrite, fn: () => withSite({
  work: { label: "Work", apps: ["a"], theme: { preset: "work", nav: "sidebar" } },
  play: { label: "Play", apps: ["b"] },
}, async () => {
  await pick("name=ravel&space=work");
  assert.equal(editable().work.theme?.nav, "sidebar");
  assert.equal(editable().work.theme?.accent, "#2c6a5f");
  assert.equal(editable().work.theme?.preset, undefined);
  assert.deepEqual(editable().work.apps, ["a"]);
  assert.equal(editable().play.theme, undefined);
  await pick("name=ravel&space=nope");
  assert.equal(editable().work.theme?.accent, "#2c6a5f");
  assert.equal(currentTheme(), "ravel");
}) });

Deno.test({ name: "a theme that can't be saved is not picked, and the error reaches the owner", ignore: !canWrite, fn: () => withSite('{ "work": ', async () => {
  setTheme("ravel");
  await assert.rejects(() => pick("name=ravel"), /fix it/);
}) });

Deno.test({ name: "an unknown theme changes nothing", ignore: !canWrite, fn: () => withSite({ work: { label: "Work", apps: [] } }, async () => {
  await pick("name=../etc");
  assert.equal(editable().work.theme, undefined);
}) });
