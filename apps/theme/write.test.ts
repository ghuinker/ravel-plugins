import assert from "node:assert/strict";
import { themeCss } from "./write.ts";

const names = (path: string) =>
  [...Deno.readTextFileSync(new URL(path, import.meta.url)).matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]).sort();

Deno.test("both default modes set the same variables", () => {
  assert.deepEqual(names("./defaults.light.css"), names("./defaults.dark.css"));
});

Deno.test("theme.css: @import first, then the defaults, then the theme's variables last", () => {
  const css = themeCss(`:root[data-mode=dark] { --accent: red; }\n@import url("https://fonts.example/a.css");`);
  assert.ok(css.startsWith("@import"));
  assert.ok(css.indexOf(":root[data-mode=dark] { --scheme") < css.indexOf("--accent: red"));
});
