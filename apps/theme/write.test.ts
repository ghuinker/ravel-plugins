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

const canWrite = Deno.permissions.querySync({ name: "write" }).state === "granted";

Deno.test({ name: "writeTheme writes theme/ at the site root from spaces/main/apps/theme, and its client imports resolve from there", ignore: !canWrite, fn: async () => {
  const site = Deno.makeTempDirSync();
  try {
    const plugin = new URL("../../", import.meta.url).pathname;
    Deno.mkdirSync(`${site}/spaces/main`, { recursive: true });
    for (const [from, to] of [["apps", "spaces/main/apps"], ["lib", "spaces/main/lib"], ["deno.json", "deno.json"]]) {
      const copy = await new Deno.Command("cp", { args: ["-R", `${plugin}${from}`, `${site}/${to}`] }).output();
      assert.ok(copy.success, from);
    }
    const config = JSON.parse(Deno.readTextFileSync(`${site}/deno.json`));
    config.imports["@app/"] = "./spaces/main/apps/";
    Deno.writeTextFileSync(`${site}/deno.json`, JSON.stringify(config));
    const run = await new Deno.Command("deno", { args: ["run", "-A", "spaces/main/apps/theme/write.ts"], cwd: site, env: { RAVEL_SITE: site }, stderr: "piped" }).output();
    assert.ok(run.success, new TextDecoder().decode(run.stderr));
    for (const name of ["theme.css", "tokens.json", "theme.client.ts"]) assert.ok(Deno.statSync(`${site}/theme/${name}`).isFile, name);
    assert.throws(() => Deno.statSync(`${site}/spaces/main/theme`));
    const client = Deno.readTextFileSync(`${site}/theme/theme.client.ts`);
    assert.ok(client.includes('"../spaces/main/apps/shell/transition.client.ts"'), client);
    for (const [, rel] of client.matchAll(/import "([^"]+)"/g)) Deno.statSync(new URL(rel, `file://${site}/theme/theme.client.ts`));
  } finally {
    Deno.removeSync(site, { recursive: true });
  }
} });
