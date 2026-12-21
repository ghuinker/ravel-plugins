import assert from "node:assert/strict";
import { checkTheme, resolveTheme } from "@ravel/ui/presets.ts";
import { clearCanvasFolders, clearCanvasSpaces, fillSpaces, migrateFolders, removeStrayFolders } from "./migrate.ts";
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

Deno.test({ name: "a converted scenery theme has a transparent canvas, and a space.json made before that gets it once", ignore: !canWrite, fn: () => withCopy((folder) => {
  migrateFolders([folder]);
  const vars = () => JSON.parse(Deno.readTextFileSync(new URL("space.json", folder))).vars;
  assert.equal(vars().light["--ui-canvas"], "transparent");
  assert.equal(vars().dark["--ui-canvas"], "transparent");
  assert.equal(vars().dark["--ui-page"], "#000000");
  const old = JSON.parse(Deno.readTextFileSync(new URL("space.json", folder)));
  old.vars.light["--ui-canvas"] = old.vars.light["--ui-page"];
  old.vars.dark["--ui-canvas"] = "#101010";
  Deno.writeTextFileSync(new URL("space.json", folder), JSON.stringify(old));
  assert.equal(clearCanvasFolders([folder]).length, 1);
  assert.equal(vars().light["--ui-canvas"], "transparent");
  assert.equal(vars().dark["--ui-canvas"], "#101010");
  assert.deepEqual(clearCanvasFolders([folder]), []);
}) });

Deno.test({ name: "spaces of a scenery site get a transparent canvas unless they set their own", ignore: !canWrite, fn: async () => {
  const dir = await Deno.makeTempDir();
  const previous = Deno.env.get("RAVEL_SITE");
  Deno.env.set("RAVEL_SITE", dir);
  try {
    await Deno.mkdir(`${dir}/theme`);
    await Deno.writeTextFile(`${dir}/app.ts`, "export default {};\n");
    const nat = JSON.parse(Deno.readTextFileSync(new URL("spaces.json", data)));
    const own = { label: "Own", apps: [], theme: { vars: { light: { "--ui-canvas": "#eeeeee" }, dark: { "--ui-canvas": "#111111" } } } };
    await Deno.writeTextFile(`${dir}/theme/spaces.json`, JSON.stringify({ ...nat, own }));
    assert.deepEqual(await clearCanvasSpaces(false), []);
    assert.deepEqual(await clearCanvasSpaces(true), ["space work canvas"]);
    const work = editable().work.theme as { accent: string; nav: string; vars: Record<string, Record<string, string>> };
    assert.equal(work.vars.light["--ui-canvas"], "transparent");
    assert.equal(work.vars.dark["--ui-canvas"], "transparent");
    assert.equal(work.vars.dark["--ui-accent"], "#09a3e5");
    assert.equal(work.nav, "sidebar");
    assert.deepEqual(editable().own.theme, own.theme);
    assert.deepEqual(await clearCanvasSpaces(true), []);
  } finally {
    if (previous === undefined) Deno.env.delete("RAVEL_SITE");
    else Deno.env.set("RAVEL_SITE", previous);
    await Deno.remove(dir, { recursive: true });
  }
} });

Deno.test({ name: "the theme files a site got under spaces/<id>/theme/ are removed, and a file of another kind keeps its folder", ignore: !canWrite, fn: async () => {
  const dir = await Deno.makeTempDir();
  try {
    for (const space of ["main", "work"]) {
      await Deno.mkdir(`${dir}/spaces/${space}/theme`, { recursive: true });
      for (const file of ["theme.css", "tokens.json", "theme.client.ts"]) await Deno.writeTextFile(`${dir}/spaces/${space}/theme/${file}`, "x");
    }
    await Deno.writeTextFile(`${dir}/spaces/work/theme/notes.txt`, "mine");
    await Deno.mkdir(`${dir}/theme`);
    await Deno.writeTextFile(`${dir}/theme/theme.css`, "root");
    assert.equal(removeStrayFolders(dir).length, 6);
    assert.throws(() => Deno.statSync(`${dir}/spaces/main/theme`));
    assert.equal(Deno.readTextFileSync(`${dir}/spaces/work/theme/notes.txt`), "mine");
    assert.equal(Deno.readTextFileSync(`${dir}/theme/theme.css`), "root");
    assert.deepEqual(removeStrayFolders(dir), []);
    assert.deepEqual(removeStrayFolders(`${dir}/nowhere`), []);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
} });
