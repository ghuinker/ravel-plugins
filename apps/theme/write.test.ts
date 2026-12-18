import assert from "node:assert/strict";
import { legacyAliasCss } from "./convert.ts";
import { themeCss } from "./write.ts";

Deno.test("theme.css: @import first, then the backdrop, the theme's own variables per mode, then its rules", () => {
  const css = themeCss("ravel");
  assert.ok(css.indexOf(".theme-backdrop { position: fixed") < css.indexOf(":root[data-mode=light] { --r-t1"));
  assert.ok(css.indexOf(":root[data-mode=dark] { --r-t1") < css.indexOf("html { background: linear-gradient"));
  assert.ok(css.includes("--rv-sky-top: #8fabc0;") && css.includes("--rv-sky-top: #12283a;"));
});

Deno.test("theme.css defines the old tokens only as one alias block over --ui-*", () => {
  const css = themeCss("ravel");
  const rest = css.replace(legacyAliasCss(), "");
  for (const token of ["--bg:", "--card:", "--ink:", "--muted:", "--accent:", "--nav:", "--border:", "--glow:"]) assert.ok(!rest.includes(token), token);
  assert.ok(css.includes(":root,[data-app]{--bg:var(--ui-page,#fff);--card:var(--ui-card);--ink:var(--ui-ink);"));
  assert.ok(css.includes("--accent:var(--ui-accent);--active:var(--ui-accent-soft);--active-ink:var(--ui-accent-deep);--radius-field:var(--ui-control-r);--radius-pill:var(--ui-pill-r);--radius-card:var(--ui-card-r);"));
  assert.ok(!css.includes("--glow:") && !css.includes("--accent-ink:") && !css.includes("--accent-hi:"));
  assert.ok(css.includes("var(--ui-page"));
});
