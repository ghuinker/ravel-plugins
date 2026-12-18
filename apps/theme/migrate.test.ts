import assert from "node:assert/strict";
import { checkTheme, resolveTheme } from "@ravel/ui/presets.ts";
import { fillSpaces, migrateFolders } from "./migrate.ts";
import { editable } from "./spaces.ts";

const canWrite = Deno.permissions.querySync({ name: "write" }).state === "granted";
const data = new URL("./testdata/flowater/", import.meta.url);

// A copy of Nat's flowater theme folder, as read from her site.
async function withCopy(fn: (folder: URL) => Promise<void> | void) {
  const dir = await Deno.makeTempDir();
  const folder = new URL(`file://${dir}/flowater/`);
  Deno.mkdirSync(folder, { recursive: true });
  for (const file of ["extra.css", "theme.json", "vars.light.css", "vars.dark.css"]) Deno.copyFileSync(new URL(`themes/flowater/${file}`, data), new URL(file, folder));
  try {
    await fn(folder);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
}

Deno.test({ name: "a theme without a space.json gets one, and its extra.css reads --ui-*; a second run changes nothing", ignore: !canWrite, fn: () => withCopy((folder) => {
  assert.equal(migrateFolders([folder]).length, 2);
  const space = JSON.parse(Deno.readTextFileSync(new URL("space.json", folder)));
  checkTheme(space, "shell");
  assert.equal(resolveTheme(space).dark["--ui-page"], "#000000");
  const extra = Deno.readTextFileSync(new URL("extra.css", folder));
  assert.ok(extra.includes("var(--ui-accent)") && !extra.includes("var(--accent)") && !extra.includes("var(--bg)"));
  assert.ok(Deno.readTextFileSync(new URL("vars.dark.css", folder)).includes("--accent: #09a3e5"));
  assert.deepEqual(migrateFolders([folder]), []);
}) });

Deno.test({ name: "a theme that already has a space.json keeps it", ignore: !canWrite, fn: () => withCopy((folder) => {
  Deno.writeTextFileSync(new URL("space.json", folder), '{ "accent": "#111111" }\n');
  migrateFolders([folder]);
  assert.equal(Deno.readTextFileSync(new URL("space.json", folder)), '{ "accent": "#111111" }\n');
}) });

Deno.test({ name: "a space without a theme gets the picked one; Nat's work space keeps its own", ignore: !canWrite, fn: async () => {
  const dir = await Deno.makeTempDir();
  const previous = Deno.env.get("RAVEL_SITE");
  Deno.env.set("RAVEL_SITE", dir);
  try {
    await Deno.mkdir(`${dir}/theme`);
    await Deno.writeTextFile(`${dir}/app.ts`, "export default {};\n");
    const nat = JSON.parse(Deno.readTextFileSync(new URL("spaces.json", data)));
    await Deno.writeTextFile(`${dir}/theme/spaces.json`, JSON.stringify({ ...nat, play: { label: "Play", apps: [] } }));
    assert.deepEqual(await fillSpaces({ accent: "#222222" }), ["space play theme"]);
    assert.deepEqual(editable().work.theme, nat.work.theme);
    assert.deepEqual(editable().play.theme, { accent: "#222222" });
    assert.deepEqual(await fillSpaces({ accent: "#333333" }), []);
    assert.deepEqual(await fillSpaces(undefined), []);
  } finally {
    if (previous === undefined) Deno.env.delete("RAVEL_SITE");
    else Deno.env.set("RAVEL_SITE", previous);
    await Deno.remove(dir, { recursive: true });
  }
} });
