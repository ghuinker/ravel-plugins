import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { editable, IMPLICIT, saveTheme, spaces } from "./spaces.ts";

const withSite = async (fn: (dir: string) => Promise<void>) => {
  const dir = await Deno.makeTempDir();
  await Deno.mkdir(`${dir}/theme`);
  await Deno.writeTextFile(`${dir}/app.ts`, "export default {};\n");
  const previous = Deno.env.get("RAVEL_SITE");
  Deno.env.set("RAVEL_SITE", dir);
  try {
    await fn(dir);
  } finally {
    if (previous === undefined) Deno.env.delete("RAVEL_SITE");
    else Deno.env.set("RAVEL_SITE", previous);
    await Deno.remove(dir, { recursive: true });
  }
};

Deno.test("without spaces.json the implicit space is edited and the root gets none", () => withSite(async () => {
  assertEquals(spaces(), undefined);
  assertEquals(editable(), IMPLICIT);
}));

Deno.test("saveTheme writes the file, keeps the space's apps and bumps app.ts", () => withSite(async (dir) => {
  const before = (await Deno.stat(`${dir}/app.ts`)).mtime!;
  await new Promise((r) => setTimeout(r, 20));
  assertEquals(await saveTheme("main", { preset: "work", accent: "#2c6a5f", radius: 10 }), null);
  assertEquals(spaces()?.main.theme, { preset: "work", accent: "#2c6a5f", radius: 10 });
  assertEquals(spaces()?.main.label, "Home");
  assertEquals((await Deno.stat(`${dir}/app.ts`)).mtime!.getTime() > before.getTime(), true);
}));

Deno.test("an empty theme clears the space's theme", () => withSite(async () => {
  await saveTheme("main", { preset: "personal" });
  await saveTheme("main", {});
  assertEquals(spaces()?.main.theme, undefined);
}));

Deno.test("a bad theme or space is refused and nothing is written", () => withSite(async (dir) => {
  assertStringIncludes((await saveTheme("main", { radius: 99 }))!, "radius");
  assertEquals(await saveTheme("nope", {}), "no such space");
  assertEquals(await Deno.stat(`${dir}/theme/spaces.json`).then(() => true, () => false), false);
}));
