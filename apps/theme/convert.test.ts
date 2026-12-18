import assert from "node:assert/strict";
import { resolveTheme } from "@ravel/ui/presets.ts";
import { hasScenery, modernizeCss, parseVars, privateVars, spaceThemeFromVars, transparentCanvas } from "./convert.ts";

const flowater = (file: string) => Deno.readTextFileSync(new URL(`./testdata/flowater/themes/flowater/${file}`, import.meta.url));

Deno.test("a vars file's declarations are read by name", () => {
  assert.deepEqual(parseVars("--a: 1;\n--b: rgb(0 0 0 / .5);"), { "--a": "1", "--b": "rgb(0 0 0 / .5)" });
});

Deno.test("Nat's flowater tokens become a space theme that resolves", () => {
  const theme = spaceThemeFromVars(flowater("vars.light.css"), flowater("vars.dark.css"));
  assert.equal(theme.accent, "#0788c4");
  assert.equal(theme.radius, 24);
  const vars = theme.vars as { light: Record<string, string>; dark: Record<string, string> };
  assert.equal(vars.light["--ui-page"], "#e6edf2");
  assert.equal(vars.dark["--ui-page"], "#000000");
  assert.equal(vars.dark["--ui-card"], "#16202a");
  assert.equal(vars.dark["--ui-accent"], "#09a3e5");
  assert.equal(vars.dark["--ui-accent-deep"], "#b9e6f8");
  const resolved = resolveTheme(theme);
  assert.equal(resolved.dark["--ui-card"], "#16202a");
  assert.equal(resolved.light["--ui-card"], "#ffffff");
  assert.equal(resolved.light["--ui-r-phone"], "24px");
});

Deno.test("only the variables a theme's own CSS reads stay in its vars files", () => {
  const kept = privateVars(flowater("vars.dark.css"));
  assert.ok(kept.includes("--rv-sky-top: #000000;") && kept.includes("--r-t1: #09a3e5;"));
  for (const token of ["--bg:", "--card:", "--accent:", "--ink:", "--radius-card:", "--scheme:"]) assert.ok(!kept.includes(token), token);
});

Deno.test("CSS reading the old tokens reads --ui-* afterwards", () => {
  assert.equal(modernizeCss("a{color:var(--accent);background:var( --bg )}b{color:var(--accent, red);background:var(--bg,#111)}"), "a{color:var(--ui-accent);background:var(--ui-page,#fff)}b{color:var(--ui-accent, red);background:var(--ui-page,#111)}");
  assert.equal(modernizeCss("a{color:var(--rv-dot);width:var(--ui-gutter)}"), "a{color:var(--rv-dot);width:var(--ui-gutter)}");
  const flat = modernizeCss(flowater("extra.css"));
  assert.ok(flat.includes("color-mix(in srgb, var(--ui-accent) 30%, transparent)") && flat.includes("var(--ui-page,#fff)"));
  assert.equal(modernizeCss(flat), flat);
});

Deno.test("a theme with a backdrop layer or a script has scenery", () => {
  assert.ok(hasScenery(flowater("extra.css")));
  assert.ok(hasScenery("", true));
  assert.ok(!hasScenery("a{color:red}") && !hasScenery(undefined));
});

Deno.test("scenery themes convert with a transparent canvas and the page colour kept", () => {
  const theme = spaceThemeFromVars(flowater("vars.light.css"), flowater("vars.dark.css"), true);
  const vars = theme.vars as { light: Record<string, string>; dark: Record<string, string> };
  assert.equal(vars.dark["--ui-canvas"], "transparent");
  assert.equal(vars.dark["--ui-page"], "#000000");
  assert.equal(resolveTheme(theme).light["--ui-canvas"], "transparent");
  assert.equal(spaceThemeFromVars(flowater("vars.light.css"), flowater("vars.dark.css")).vars && (spaceThemeFromVars(flowater("vars.light.css"), flowater("vars.dark.css")).vars as typeof vars).dark["--ui-canvas"], "#000000");
});

Deno.test("transparentCanvas keeps a canvas the theme sets apart from the page and handles flat vars", () => {
  assert.deepEqual(transparentCanvas({ accent: "#111111" }).vars, { light: { "--ui-canvas": "transparent" }, dark: { "--ui-canvas": "transparent" } });
  assert.deepEqual(transparentCanvas({ vars: { "--ui-canvas": "#fafafa" } } as never).vars, { "--ui-canvas": "#fafafa" });
  assert.deepEqual(transparentCanvas({ vars: { "--ui-page": "#fff", "--ui-canvas": "#fff" } } as never).vars, { "--ui-page": "#fff", "--ui-canvas": "transparent" });
});
