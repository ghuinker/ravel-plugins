// The space themes live in theme/spaces.json: { <space id>: { label, icon?, apps, theme? } }, the root app.ts's `spaces`. The root app.ts reads it with spaces(), so pages never rewrite app.ts text.
import { appChanged } from "@ravel/app.ts";
import type { SpaceDef, ThemeDef } from "@ravel/app.ts";
import { checkTheme } from "@ravel/ui/presets.ts";

const site = () => Deno.env.get("RAVEL_SITE")!;
const file = () => `${site()}/theme/spaces.json`;

/** What a site without a spaces.json has: its one implicit space, which the core names "main". */
export const IMPLICIT: Record<string, SpaceDef> = { main: { label: "Home", apps: [] } };

const read = (): Record<string, SpaceDef> | undefined => {
  try {
    const parsed = JSON.parse(Deno.readTextFileSync(file()));
    return parsed && typeof parsed === "object" && Object.keys(parsed).length ? parsed : undefined;
  } catch {
    return undefined;
  }
};

/** The apps with an app.ts, by folder name. */
const installed = (): string[] => {
  try {
    return [...Deno.readDirSync(`${site()}/apps`)].filter((e) => e.isDirectory && exists(`${site()}/apps/${e.name}/app.ts`)).map((e) => e.name).sort();
  } catch {
    return [];
  }
};

const exists = (path: string) => {
  try {
    return Deno.statSync(path).isFile;
  } catch {
    return false;
  }
};

/** A site with one space holds every app in it: an app no one listed (a new one) joins that space without anyone editing spaces.json. With several spaces an unlisted app stays shared by all of them. */
const withUnlisted = (all: Record<string, SpaceDef>): Record<string, SpaceDef> => {
  const ids = Object.keys(all);
  if (ids.length !== 1) return all;
  const only = all[ids[0]];
  const extra = installed().filter((name) => !only.apps.includes(name));
  return extra.length ? { [ids[0]]: { ...only, apps: [...only.apps, ...extra] } } : all;
};

/** For the root app.ts: `spaces: spaces()`. Undefined (no file) leaves the site with its implicit space. */
export const spaces = (): Record<string, SpaceDef> | undefined => {
  const all = read();
  return all && withUnlisted(all);
};

/** The spaces the theme pane edits: the file's, or the implicit one. */
export const editable = (): Record<string, SpaceDef> => read() ?? IMPLICIT;

/** Validates and stores one space's theme (an empty one clears it), then makes the worker reload the root app.ts. */
export async function saveTheme(id: string, theme: ThemeDef): Promise<string | null> {
  const all = structuredClone(editable());
  if (!all[id]) return "no such space";
  const clean: ThemeDef = JSON.parse(JSON.stringify(theme));
  try {
    checkTheme(clean, "shell");
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  if (Object.keys(clean).length) all[id].theme = clean;
  else delete all[id].theme;
  await Deno.writeTextFile(file(), JSON.stringify(all, null, 2) + "\n");
  // The worker re-imports the root app.ts only when its mtime changes, and spaces() runs at import.
  const now = new Date();
  await Deno.utime(`${site()}/app.ts`, now, now);
  await appChanged().catch(() => {});
  return null;
}
