import assert from "node:assert/strict";
import { currentTheme, DEFAULT_THEME, listThemes, setTheme, themeLabel } from "./site-theme.ts";
import { currentMode, dialValues, savePick } from "./picks.ts";
import { themeDials } from "./theme-dials.ts";
import { installedThemes, themeFolder, themeSpace } from "./installed.ts";
import { parseVars } from "./convert.ts";
import { checkTheme } from "@ravel/ui/presets.ts";

const varsOf = (name: string, mode: string) => Deno.readTextFileSync(new URL(`../${themeFolder(name)}/vars.${mode}.css`, import.meta.url));
const noHighland = !listThemes().includes("highland"); // Highland lives in the owner's private my-themes app

Deno.test("defaults to Ravel, and a stored theme that no longer exists falls back to it", () => {
  assert.equal(currentTheme(), DEFAULT_THEME);
  assert.equal(DEFAULT_THEME, "ravel");
  assert.equal(listThemes()[0], "ravel");
  assert.equal(currentMode(), "light");
});

Deno.test({ name: "a theme's label comes from its theme.json", ignore: noHighland, fn: () => {
  assert.equal(themeLabel("highland"), "Highland");
} });

Deno.test("setTheme saves a known theme and rejects an unknown one", () => {
  assert.equal(setTheme("ravel"), true);
  assert.equal(currentTheme(), "ravel");
  assert.equal(setTheme("../etc"), false);
  assert.equal(currentTheme(), "ravel");
});

Deno.test("every theme puts a valid space theme on a space and keeps the same private variables in both modes", () => {
  for (const name of listThemes()) {
    const space = themeSpace(name);
    assert.ok(space, `${name} has no space theme`);
    checkTheme(space, "shell");
    assert.deepEqual(Object.keys(parseVars(varsOf(name, "light"))).sort(), Object.keys(parseVars(varsOf(name, "dark"))).sort(), `${name}: light and dark define different variables`);
  }
});

Deno.test("Ravel's space theme sets the colours the pages read, in both modes", () => {
  const { vars } = themeSpace("ravel")! as { vars: { light: Record<string, string>; dark: Record<string, string> } };
  for (const mode of [vars.light, vars.dark]) for (const name of ["--ui-page", "--ui-card", "--ui-ink", "--ui-mute", "--ui-accent", "--ui-line"]) assert.ok(mode[name], name);
  assert.notEqual(vars.light["--ui-card"], vars.dark["--ui-card"]);
});

Deno.test({ name: "a dial is validated and saved", ignore: noHighland, fn: () => {
  const cows = themeDials("highland")[0];
  assert.equal(savePick("cows", String(cows.max + 1)), false);
  assert.equal(savePick("cows", "x"), false);
  assert.equal(savePick("nonsense", "1"), false);
  assert.equal(savePick("cows", "2"), true);
  assert.deepEqual(dialValues("highland"), { cows: 2 });
  assert.deepEqual(dialValues("ravel"), {});
} });

Deno.test("installed themes come from folders with a theme.json or space.json", () => {
  assert.deepEqual([...listThemes()].sort(), installedThemes().map((theme) => theme.name));
  assert.equal(themeFolder("ravel"), "theme/themes/ravel");
});

const canWriteThemes = Deno.permissions.querySync({ name: "write", path: new URL("./themes/", import.meta.url) }).state === "granted";

// Needs write access to apps/theme/themes (the test profile in deno.json grants it, but deno.json is not in git).
Deno.test({ name: "a theme folder with only var files is found by its folder name, and its tokens become its space theme", ignore: !canWriteThemes, fn: () => {
  const dir = new URL("./themes/legacy/", import.meta.url);
  Deno.mkdirSync(dir, { recursive: true });
  try {
    for (const mode of ["light", "dark"]) Deno.writeTextFileSync(new URL(`vars.${mode}.css`, dir), `--bg: #123456; --accent: #ff0000;`);
    const found = installedThemes().find((theme) => theme.name === "legacy");
    assert.equal(found?.path, "theme/themes/legacy");
    assert.deepEqual(found?.dials, []);
    assert.equal(themeSpace("legacy")?.accent, "#ff0000");
  } finally {
    Deno.removeSync(dir, { recursive: true });
  }
}});
