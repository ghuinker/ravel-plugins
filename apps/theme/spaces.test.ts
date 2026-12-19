import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
// sdk/apps.ts reads RAVEL_SITE once at import, so the site whose apps the tests list is set before spaces.ts loads.
const fixture = Deno.permissions.querySync({ name: "write" }).state === "granted" ? Deno.makeTempDirSync() : "/nonexistent/ravel-test-site";
const outer = Deno.env.get("RAVEL_SITE");
Deno.env.set("RAVEL_SITE", fixture);
const { editable, IMPLICIT, saveTheme, spaces, spacesError } = await import("./spaces.ts");
if (outer === undefined) Deno.env.delete("RAVEL_SITE");
else Deno.env.set("RAVEL_SITE", outer);

// The test profile the updater runs grants read and env only, so the tests that store a theme skip there and run with write.
const canWrite = Deno.permissions.querySync({ name: "write" }).state === "granted";

const withDir = async (dir: string, fn: (dir: string) => Promise<void>) => {
  const previous = Deno.env.get("RAVEL_SITE");
  Deno.env.set("RAVEL_SITE", dir);
  try {
    await fn(dir);
  } finally {
    if (previous === undefined) Deno.env.delete("RAVEL_SITE");
    else Deno.env.set("RAVEL_SITE", previous);
  }
};

const missing = "/nonexistent/ravel-test-site";
const withoutFiles = (fn: (dir: string) => Promise<void>) => withDir(missing, fn);

const withSite = async (fn: (dir: string) => Promise<void>) => {
  const dir = fixture;
  await Deno.mkdir(`${dir}/theme`);
  await Deno.writeTextFile(`${dir}/app.ts`, "export default {};\n");
  try {
    await withDir(dir, fn);
  } finally {
    await Deno.remove(dir, { recursive: true });
    await Deno.mkdir(dir);
  }
};

Deno.test("without spaces.json the implicit space is edited and the root gets none", () => withoutFiles(async () => {
  assertEquals(spaces(), undefined);
  assertEquals(editable(), IMPLICIT);
}));

Deno.test({ name: "saveTheme writes the file, keeps the space's apps and bumps app.ts", ignore: !canWrite, fn: () => withSite(async (dir) => {
  const before = (await Deno.stat(`${dir}/app.ts`)).mtime!;
  await new Promise((r) => setTimeout(r, 20));
  assertEquals(await saveTheme("main", { preset: "work", accent: "#2c6a5f", radius: 10 }), null);
  assertEquals(spaces()?.main.theme, { preset: "work", accent: "#2c6a5f", radius: 10 });
  assertEquals(spaces()?.main.label, "Home");
  assertEquals((await Deno.stat(`${dir}/app.ts`)).mtime!.getTime() > before.getTime(), true);
}) });

Deno.test({ name: "an empty theme clears the space's theme", ignore: !canWrite, fn: () => withSite(async () => {
  await saveTheme("main", { preset: "personal" });
  await saveTheme("main", {});
  assertEquals(spaces()?.main.theme, undefined);
}) });

Deno.test({ name: "with one space an app no one listed joins it; with several it stays shared", ignore: !canWrite, fn: () => withSite(async (dir) => {
  for (const name of ["notes", "partners"]) {
    await Deno.mkdir(`${dir}/spaces/main/apps/${name}`, { recursive: true });
    await Deno.writeTextFile(`${dir}/spaces/main/apps/${name}/app.ts`, "export default {};\n");
  }
  await Deno.mkdir(`${dir}/spaces/main/apps/empty`);
  await Deno.writeTextFile(`${dir}/theme/spaces.json`, JSON.stringify({ main: { label: "Home", apps: ["notes"], theme: { preset: "work" } } }));
  assertEquals(spaces()?.main.apps, ["notes", "partners"]);
  assertEquals(spaces()?.main.theme, { preset: "work" });
  assertEquals(editable().main.apps, ["notes"]);
  await Deno.writeTextFile(`${dir}/theme/spaces.json`, JSON.stringify({ main: { label: "Home", apps: ["notes"] }, play: { label: "Play", apps: [] } }));
  assertEquals(spaces()?.main.apps, ["notes"]);
}) });

Deno.test("a bad theme or space is refused and nothing is written", () => withoutFiles(async (dir) => {
  assertStringIncludes((await saveTheme("main", { radius: 99 }))!, "radius");
  assertEquals(await saveTheme("nope", {}), "no such space");
  assertEquals(await Deno.stat(`${dir}/theme/spaces.json`).then(() => true, () => false), false);
}));

Deno.test({ name: "a spaces.json that won't parse keeps the last good spaces, is reported, and is never written over", ignore: !canWrite, fn: () => withSite(async (dir) => {
  const good = JSON.stringify({ main: { label: "Home", apps: ["notes"], theme: { preset: "work" } } });
  await Deno.writeTextFile(`${dir}/theme/spaces.json`, good);
  assertEquals(spaces()?.main.theme, { preset: "work" });
  await Deno.writeTextFile(`${dir}/theme/spaces.json`, '{ "main": { "label": ');
  assertEquals(spaces()?.main.theme, { preset: "work" });
  assertStringIncludes(spacesError()!, "spaces.json");
  assertStringIncludes((await saveTheme("main", { preset: "personal" }))!, "fix it");
  assertEquals(await Deno.readTextFile(`${dir}/theme/spaces.json`), '{ "main": { "label": ');
  await Deno.writeTextFile(`${dir}/theme/spaces.json`, good);
  assertEquals(spacesError(), undefined);
}) });
